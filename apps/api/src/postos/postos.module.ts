import { Module } from '@nestjs/common';
import { PostosController } from './postos.controller';
import { PostosRepositorio, PostosRepositorioDrizzle } from './postos.repositorio';
import { PostosService } from './postos.service';

@Module({
  controllers: [PostosController],
  providers: [{ provide: PostosRepositorio, useClass: PostosRepositorioDrizzle }, PostosService],
})
export class PostosModule {}
