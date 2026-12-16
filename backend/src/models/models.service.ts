import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ModelsService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.creatorModel.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async create(input: {
    name: string;
    description?: string;
    languages?: string;
    availability?: string;
    notes?: string;
  }) {
    const normalizedName = input.name.trim();
    if (!normalizedName) throw new BadRequestException('Le nom du modèle est requis.');
    const existing = await this.prisma.creatorModel.findUnique({
      where: { name: normalizedName },
      select: { id: true },
    });
    if (existing) throw new BadRequestException('Ce modèle existe déjà.');
    return this.prisma.creatorModel.create({
      data: {
        name: normalizedName,
        description: input.description?.trim() || null,
        languages: input.languages?.trim() || null,
        availability: input.availability?.trim() || null,
        notes: input.notes?.trim() || null,
      },
    });
  }

  async update(id: string, input: {
    name?: string;
    description?: string;
    languages?: string;
    availability?: string;
    notes?: string;
  }) {
    const name = input.name?.trim();
    if (name === '') throw new BadRequestException('Le nom du modèle est requis.');
    try {
      return await this.prisma.creatorModel.update({
        where: { id },
        data: {
          ...(name ? { name } : {}),
          ...(input.description !== undefined ? { description: input.description.trim() || null } : {}),
          ...(input.languages !== undefined ? { languages: input.languages.trim() || null } : {}),
          ...(input.availability !== undefined ? { availability: input.availability.trim() || null } : {}),
          ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
        },
      });
    } catch {
      throw new BadRequestException('Modèle introuvable ou nom déjà utilisé.');
    }
  }
}
