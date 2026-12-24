import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MediaKind,
  PayoutCurrency,
  PayoutStatus,
  ScriptScope,
  UserRole,
} from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type {
  CreateInvoiceDto,
  CreatePayoutDto,
  CreateMediaDto,
  CreateSaleDto,
  CreateScriptDto,
  CreateShiftDto,
  UpdateWalletDto,
} from './workspace.dto.js';

const managers: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.MANAGER,
];
const teamRoles: UserRole[] = [UserRole.CHATTEUR, UserRole.VIRTUAL_ASSISTANT];
const payoutRates = {
  CHATTEUR: 10,
  VIRTUAL_ASSISTANT: 10,
  MANAGER: 5,
} as const;
const podiumRates = [2, 1, 1];
const EUR_TO_USD = 1.08;
const parisDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const parisParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

@Injectable()
export class WorkspaceService {
  constructor(private readonly prisma: PrismaService) {}

  /** A media model is eligible only when it is bound to a connected Telegram account. */
  async listAvailableMediaModels() {
    const rows = await this.prisma.creatorModel.findMany({
      where: { socialMedia: { isNot: null } },
      select: { id: true, name: true, description: true, socialMedia: { select: { id: true, displayName: true, phoneNumber: true, telegramUserId: true, telegramSync: { select: { status: true } } } } },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => ({ ...row, synchronized: row.socialMedia?.telegramSync?.status === 'READY' }));
  }

  async getWallet(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { walletAddress: true, walletCurrency: true, autoWithdraw: true },
    });
    if (!user) throw new NotFoundException('Utilisateur introuvable.');
    return user;
  }

  updateWallet(userId: string, input: UpdateWalletDto) {
    const address = input.address.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
      throw new BadRequestException('Adresse Solana invalide.');
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        walletAddress: address,
        walletCurrency: input.currency,
        ...(input.autoWithdraw === undefined
          ? {}
          : { autoWithdraw: input.autoWithdraw }),
      },
      select: { walletAddress: true, walletCurrency: true, autoWithdraw: true },
    });
  }

  async listPayouts(userId: string, role: UserRole) {
    const rows = await this.prisma.agencyPayout.findMany({
      where: managers.includes(role) ? {} : { memberId: userId },
      orderBy: { at: 'desc' },
    });
    return rows.map((row) => ({
      ...row,
      amountEur: Number(row.amountEur),
      amountUsd: Number(row.amountUsd),
      at: row.at.getTime(),
      status: row.status.toLowerCase(),
    }));
  }

  async createPayout(userId: string, input: CreatePayoutDto) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user?.walletAddress)
        throw new BadRequestException(
          'Enregistre une adresse Solana avant le retrait.',
        );
      if (user.walletCurrency !== input.currency) {
        throw new BadRequestException(
          'La devise demandée ne correspond pas au portefeuille enregistré.',
        );
      }
      const availableEur = await this.availableEur(userId, tx);
      const amountEur = this.round2(input.amountUsd / EUR_TO_USD);
      if (input.amountUsd < 20 || amountEur > availableEur + 0.005) {
        throw new BadRequestException(
          'Le montant dépasse le solde disponible ou le minimum de retrait.',
        );
      }
      const payout = await tx.agencyPayout.create({
        data: {
          userId,
          memberId: userId,
          memberName: user.name ?? user.username,
          memberLogin: user.username,
          amountEur,
          amountUsd: input.amountUsd,
          currency: input.currency,
          address: user.walletAddress,
        },
      });
      return {
        ...payout,
        amountEur: Number(payout.amountEur),
        amountUsd: Number(payout.amountUsd),
        at: payout.at.getTime(),
        status: payout.status.toLowerCase(),
      };
    });
  }

  async listInvoices(userId: string, role: UserRole) {
    const rows = await this.prisma.agencyInvoice.findMany({
      where: managers.includes(role) ? {} : { memberId: userId },
      orderBy: { at: 'desc' },
    });
    return rows.map((row) => this.invoiceResult(row));
  }

  async createInvoice(
    actorId: string,
    role: UserRole,
    input: CreateInvoiceDto,
  ) {
    const memberId = managers.includes(role) ? input.memberId : actorId;
    if (!managers.includes(role) && input.memberId !== actorId) {
      throw new ForbiddenException(
        'Vous pouvez uniquement créer votre facture.',
      );
    }
    const start = new Date(input.periodStart);
    const end = new Date(input.periodStart + 7 * 86_400_000);
    if (!Number.isFinite(start.getTime()) || end.getTime() > Date.now()) {
      throw new BadRequestException(
        'La facture est disponible après la fin de la semaine.',
      );
    }
    const [existing, member] = await Promise.all([
      this.prisma.agencyInvoice.findUnique({
        where: { memberId_periodStart: { memberId, periodStart: start } },
      }),
      this.prisma.user.findUnique({ where: { id: memberId } }),
    ]);
    if (existing) return this.invoiceResult(existing);
    if (
      !member ||
      (!teamRoles.includes(member.role) && member.role !== UserRole.MANAGER)
    ) {
      throw new NotFoundException('Membre rémunéré introuvable.');
    }
    const weekly = await this.weeklyPay(memberId, start, end);
    if (weekly.salary <= 0)
      throw new BadRequestException(
        'Aucun montant à facturer pour cette semaine.',
      );
    const lines = weekly.lines;
    const invoice = await this.prisma.agencyInvoice.create({
      data: {
        userId: memberId,
        memberId,
        memberName: member.name ?? member.username,
        memberLogin: member.username,
        number: `DA-${start.toISOString().slice(0, 10).replaceAll('-', '')}-${memberId.slice(0, 8)}`,
        periodStart: start,
        periodEnd: end,
        lines,
        totalEur: weekly.salary,
        totalUsd: this.round2(weekly.salary * EUR_TO_USD),
        currency: member.walletCurrency,
        address: member.walletAddress,
      },
    });
    return this.invoiceResult(invoice);
  }

  async listMedia() {
    const rows = await this.prisma.mediaAsset.findMany({
      select: {
        id: true,
        modelId: true,
        name: true,
        kind: true,
        mimeType: true,
        size: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      ...row,
      kind: row.kind.toLowerCase(),
      createdAt: row.createdAt.getTime(),
      url: `/workspace/media/${row.id}/content`,
    }));
  }

  async createMedia(
    ownerId: string,
    input: CreateMediaDto,
    file: {
      originalname: string;
      mimetype: string;
      size: number;
      buffer: Buffer;
    },
  ) {
    if (!file || !/^(image|video)\//.test(file.mimetype)) {
      throw new BadRequestException(
        'Seules les images et vidéos sont acceptées.',
      );
    }
    if (file.size > 20 * 1024 * 1024) {
      throw new BadRequestException(
        'La taille maximale par fichier est 20 Mo.',
      );
    }
    const model = await this.prisma.creatorModel.findFirst({
      where: { id: input.modelId, socialMedia: { isNot: null } },
      select: { id: true },
    });
    if (!model) throw new NotFoundException('Le modèle doit être associé à un compte Telegram enregistré.');
    const asset = await this.prisma.mediaAsset.create({
      data: {
        ownerId,
        modelId: model.id,
        name: file.originalname.slice(0, 255),
        kind: file.mimetype.startsWith('video/')
          ? MediaKind.VIDEO
          : MediaKind.IMAGE,
        mimeType: file.mimetype,
        size: file.size,
        content: Uint8Array.from(file.buffer),
      },
      select: {
        id: true,
        modelId: true,
        name: true,
        kind: true,
        mimeType: true,
        size: true,
        createdAt: true,
      },
    });
    return {
      ...asset,
      kind: asset.kind.toLowerCase(),
      createdAt: asset.createdAt.getTime(),
      url: `/workspace/media/${asset.id}/content`,
    };
  }

  async mediaContent(id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id },
      select: { content: true, mimeType: true, name: true },
    });
    if (!asset) throw new NotFoundException('Média introuvable.');
    return {
      buffer: Buffer.from(asset.content),
      mimeType: asset.mimeType,
      name: asset.name,
    };
  }

  async removeMedia(id: string) {
    await this.prisma.mediaAsset.delete({ where: { id } });
    return { deleted: true, id };
  }

  listTeam() {
    return this.prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: [UserRole.MANAGER, ...teamRoles] },
      },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        isActive: true,
        walletAddress: true,
        walletCurrency: true,
        autoWithdraw: true,
      },
      orderBy: [{ role: 'asc' }, { name: 'asc' }, { username: 'asc' }],
    });
  }

  listScripts(userId: string) {
    return this.prisma.crmScript.findMany({
      where: {
        OR: [{ scope: ScriptScope.GLOBAL }, { ownerId: userId }],
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  createScript(input: CreateScriptDto, ownerId: string, role: UserRole) {
    const scope =
      input.scope === 'GLOBAL' && managers.includes(role)
        ? ScriptScope.GLOBAL
        : ScriptScope.PERSONAL;
    return this.prisma.crmScript.create({
      data: {
        title: input.title.trim(),
        text: input.text.trim(),
        ownerId,
        scope,
      },
    });
  }

  async removeScript(id: string, userId: string, role: UserRole) {
    const script = await this.prisma.crmScript.findUnique({ where: { id } });
    if (!script) throw new NotFoundException('Script introuvable.');
    if (script.ownerId !== userId && !managers.includes(role)) {
      throw new ForbiddenException('Vous ne pouvez pas supprimer ce script.');
    }
    await this.prisma.crmScript.delete({ where: { id } });
    return { deleted: true, id };
  }

  async listShifts(from?: string, to?: string) {
    return this.prisma.workShift.findMany({
      where:
        from || to
          ? {
              date: {
                ...(from ? { gte: this.parseDate(from) } : {}),
                ...(to ? { lte: this.parseDate(to) } : {}),
              },
            }
          : {},
      include: { user: { select: { id: true, name: true, username: true } } },
      orderBy: [{ date: 'asc' }, { start: 'asc' }],
    });
  }

  async createShift(input: CreateShiftDto) {
    if (!teamRoles.includes(input.position)) {
      throw new BadRequestException(
        'Un créneau doit être attribué à un chatteur ou assistant virtuel.',
      );
    }
    if (
      !/^\d{2}:\d{2}$/.test(input.start) ||
      !/^\d{2}:\d{2}$/.test(input.end) ||
      input.end <= input.start
    ) {
      throw new BadRequestException('Les horaires du créneau sont invalides.');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        isActive: true,
      },
    });
    if (!user || !user.isActive || user.role !== input.position) {
      throw new BadRequestException(
        'Le membre sélectionné doit être actif et avoir ce rôle.',
      );
    }
    return this.prisma.workShift.create({
      data: {
        userId: input.userId,
        date: this.parseDate(input.date),
        position: input.position,
        start: input.start,
        end: input.end,
      },
      include: { user: { select: { id: true, name: true, username: true } } },
    });
  }

  async removeShift(id: string) {
    await this.prisma.workShift.delete({ where: { id } });
    return { deleted: true, id };
  }

  listSales(userId: string, role: UserRole, from?: string, to?: string) {
    return this.prisma.agencySale
      .findMany({
        where: {
          ...(!managers.includes(role) ? { agentId: userId } : {}),
          ...(from || to
            ? {
                at: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lt: new Date(to) } : {}),
                },
              }
            : {}),
        },
        orderBy: { at: 'desc' },
      })
      .then((sales) =>
        sales.map((sale) => ({
          ...sale,
          amount: Number(sale.amount),
          at: sale.at.getTime(),
        })),
      );
  }

  async createSale(input: CreateSaleDto, actorId: string, role: UserRole) {
    const userId = managers.includes(role)
      ? (input.userId ?? actorId)
      : actorId;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        isActive: true,
      },
    });
    if (!user || !user.isActive || !teamRoles.includes(user.role)) {
      throw new BadRequestException(
        'La vente doit être attribuée à un membre actif de l’équipe.',
      );
    }
    const sale = await this.prisma.agencySale.create({
      data: {
        at: input.at ? new Date(input.at) : new Date(),
        amount: input.amount,
        label: input.label.trim(),
        fan: input.fan.trim(),
        fanProfileUrl: input.fanProfileUrl,
        userId,
        agentId: user.id,
        agentName: user.name ?? user.id,
        agentUsername: user.username,
        agentRole: user.role,
        modelId: input.modelId,
        mediaId: input.mediaId,
      },
    });
    return { ...sale, amount: Number(sale.amount), at: sale.at.getTime() };
  }

  private parseDate(value: string) {
    const date = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()))
      throw new BadRequestException('Date invalide.');
    return date;
  }

  private round2(value: number) {
    return Math.round(value * 100) / 100;
  }

  private parisWeekStart(at: number) {
    const values = Object.fromEntries(
      parisDate
        .formatToParts(at)
        .map((part) => [part.type, Number(part.value)]),
    );
    const calendarDay = Date.UTC(values.year!, values.month! - 1, values.day!);
    const monday =
      calendarDay - ((new Date(calendarDay).getUTCDay() + 6) % 7) * 86_400_000;
    let instant = monday;
    for (let i = 0; i < 3; i++) {
      const parts = Object.fromEntries(
        parisParts
          .formatToParts(instant)
          .map((part) => [part.type, Number(part.value)]),
      );
      const localAsUtc = Date.UTC(
        parts.year!,
        parts.month! - 1,
        parts.day!,
        parts.hour!,
        parts.minute!,
        parts.second!,
      );
      instant += monday - localAsUtc;
    }
    return instant;
  }

  private async weeklyPay(
    memberId: string,
    start: Date,
    end: Date,
    client?: Prisma.TransactionClient,
  ) {
    const db = client ?? this.prisma;
    const [sales, members] = await Promise.all([
      db.agencySale.findMany({ where: { at: { gte: start, lt: end } } }),
      db.user.findMany({
        where: {
          role: {
            in: [
              UserRole.CHATTEUR,
              UserRole.VIRTUAL_ASSISTANT,
              UserRole.MANAGER,
            ],
          },
        },
        select: { id: true, role: true, name: true, username: true },
      }),
    ]);
    const totals = new Map<string, number>();
    for (const sale of sales)
      totals.set(
        sale.agentId,
        (totals.get(sale.agentId) ?? 0) + Number(sale.amount),
      );
    const agencyTotal = [...totals.values()].reduce(
      (sum, amount) => sum + amount,
      0,
    );
    const member = members.find((item) => item.id === memberId);
    if (!member)
      return { salary: 0, lines: [] as { label: string; amountEur: number }[] };
    if (member.role === UserRole.MANAGER) {
      const salary = this.round2((agencyTotal * payoutRates.MANAGER) / 100);
      return {
        salary,
        lines: [
          {
            label: `Commission manager ${payoutRates.MANAGER} % sur le chiffre d'affaires de l'agence`,
            amountEur: salary,
          },
        ],
      };
    }
    const ranks = [
      ...members.filter((item) => teamRoles.includes(item.role)),
      ...sales
        .filter((sale) => !members.some((item) => item.id === sale.agentId))
        .map((sale) => ({
          id: sale.agentId,
          role: sale.agentRole,
          name: sale.agentName,
          username: sale.agentUsername,
        })),
    ]
      .map((item) => ({ ...item, total: totals.get(item.id) ?? 0 }))
      .sort((left, right) => right.total - left.total);
    const rank = ranks.findIndex((item) => item.id === memberId);
    const ownSales = totals.get(memberId) ?? 0;
    const commission = this.round2(
      (ownSales *
        payoutRates[member.role as 'CHATTEUR' | 'VIRTUAL_ASSISTANT']) /
        100,
    );
    const bonusRate = ownSales > 0 ? (podiumRates[rank] ?? 0) : 0;
    const bonus = this.round2((agencyTotal * bonusRate) / 100);
    const lines = [
      {
        label: `Commission ${payoutRates[member.role as 'CHATTEUR' | 'VIRTUAL_ASSISTANT']} % sur les ventes`,
        amountEur: commission,
      },
      ...(bonus > 0
        ? [
            {
              label: `Bonus classement ${bonusRate} % du chiffre d'affaires de l'agence`,
              amountEur: bonus,
            },
          ]
        : []),
    ].filter((line) => line.amountEur > 0);
    return { salary: this.round2(commission + bonus), lines };
  }

  private async availableEur(userId: string, client: Prisma.TransactionClient) {
    const sales = await client.agencySale.findMany({
      where: { at: { lte: new Date() } },
    });
    const grouped = new Map<number, typeof sales>();
    for (const sale of sales) {
      const start = this.parisWeekStart(sale.at.getTime());
      const group = grouped.get(start) ?? [];
      group.push(sale);
      grouped.set(start, group);
    }
    let earned = 0;
    const now = Date.now();
    for (const [start, group] of grouped) {
      if (start + 7 * 86_400_000 > now) continue;
      const result = await this.weeklyPay(
        userId,
        new Date(start),
        new Date(start + 7 * 86_400_000),
        client,
      );
      earned += result.salary;
    }
    const payouts = await client.agencyPayout.findMany({
      where: {
        memberId: userId,
        status: { in: [PayoutStatus.PENDING, PayoutStatus.PAID] },
      },
      select: { amountEur: true },
    });
    const withdrawn = payouts.reduce(
      (sum, payout) => sum + Number(payout.amountEur),
      0,
    );
    return Math.max(0, this.round2(earned - withdrawn));
  }

  private invoiceResult(row: {
    id: string;
    number: string;
    memberId: string;
    memberName: string;
    memberLogin: string;
    at: Date;
    periodStart: Date;
    periodEnd: Date;
    lines: unknown;
    totalEur: unknown;
    totalUsd: unknown;
    currency: PayoutCurrency;
    address: string | null;
  }) {
    return {
      ...row,
      at: row.at.getTime(),
      periodStart: row.periodStart.getTime(),
      periodEnd: row.periodEnd.getTime(),
      totalEur: Number(row.totalEur),
      totalUsd: Number(row.totalUsd),
    };
  }
}
