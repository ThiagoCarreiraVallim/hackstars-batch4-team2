// Download dos relatórios do agente quando o storage é local (sem S3, #102). A rota é aberta
// porque quem baixa é a Evolution (WhatsApp), sem token; vale só com a assinatura HMAC e
// dentro dos 15 min de `ArquivosTemporariosService`.
import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Publico } from '../auth/usuario-atual';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { nomeDownload } from './armazenamento';
import { ArquivosTemporariosService, type LinkLocal } from './arquivos-temporarios';

export const linkLocalSchema = z.object({
  chave: z.string().min(1).max(300),
  nome: z.string().min(1).max(160),
  tipo: z.string().min(1).max(120),
  expira: z.coerce.number().int().positive(),
  assinatura: z.string().min(1).max(100),
});

@ApiTags('arquivos')
@Controller('arquivos')
export class ArquivosTemporariosController {
  constructor(private readonly arquivos: ArquivosTemporariosService) {}

  @Publico()
  @Get('temporarios')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Baixa um relatório gerado pelo agente (link assinado de 15 min, storage local)',
  })
  @ApiConsultaZod(linkLocalSchema)
  async baixar(@Query(new ZodPipe(linkLocalSchema)) link: LinkLocal) {
    if (!this.arquivos.valido(link)) throw new ForbiddenException('Link inválido ou expirado.');
    const conteudo = await this.arquivos.ler(link.chave);
    if (!conteudo) throw new NotFoundException('Arquivo não encontrado.');
    return new StreamableFile(conteudo, {
      type: link.tipo,
      disposition: `attachment; filename="${nomeDownload(link.nome)}"`,
    });
  }
}
