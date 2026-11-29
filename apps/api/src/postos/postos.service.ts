import { Injectable, NotFoundException } from '@nestjs/common';
import { PostosRepositorio } from './postos.repositorio';
import type { FiltrosPostos, PostoResposta } from './postos.schema';

/** Leitura dos postos da rede do Prime (cadastro e preços vêm só da importação). */
@Injectable()
export class PostosService {
  constructor(private readonly repo: PostosRepositorio) {}

  listar(filtros: FiltrosPostos): Promise<PostoResposta[]> {
    return this.repo.listar(filtros);
  }

  async detalhe(id: string): Promise<PostoResposta> {
    const posto = await this.repo.porId(id);
    if (!posto) throw new NotFoundException('Posto não encontrado.');
    return posto;
  }
}
