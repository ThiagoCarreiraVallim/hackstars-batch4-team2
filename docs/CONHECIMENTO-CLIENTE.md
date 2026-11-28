# Conhecimento do cliente (28/11/2026)

> Fonte: documentos que o cliente usa hoje, enviados pelo time. Sem nomes de pessoas e sem telefones. Repositório público: remover este arquivo se o cliente não quiser as regras publicadas.

Cálculo da média: KM rodados desde o último abastecimento ÷ litros abastecidos agora.

| # | Bloqueio | Regra |
|---|---|---|
| 1 | Média km/l fora da faixa | Etanol 6 a 12 km/l. Gasolina 9 a 13 km/l. Diesel 5 a 13 km/l |
| 2 | Capacidade do tanque excedida | Por modelo, **editável pelo gestor de frota** (ele informa e altera). Valores a usar agora (cliente, 28/11): Strada 58 L e Oroch 45 L. Dos documentos: Uno 48 L, Polo 52 L |
| 3 | Período, data e hora restritos | **05:00 às 21:00, horário de Cuiabá** (confirmado pelo cliente em 28/11; os documentos divergiam). Editável pelo gestor |
| 4 | Intervalo do condutor | Mínimo de 120 minutos entre abastecimentos (mesmo condutor e veículo) |
| 5 | KM incorreto | O KM informado não pode ser menor que o do abastecimento anterior |
| 6 | Quantidade de abastecimentos | Máximo de 3 por dia |
| - | Pendurado/fiado | Proibido pela empresa |

## A. O que o condutor deve fazer (do manual)
- Ler o KM real do painel. Não arredondar.
- Abastecer dentro da capacidade do tanque.
- Conferir horário e intervalo antes de abastecer.
- Bloqueio: ler a mensagem, conferir odômetro, litros, horário e intervalo, corrigir com o frentista ou aguardar. Se o KM está certo e a média continua travada: acionar o setor de frotas.
- Ao pedir ajuda, informar: placa, posto (nome e município) e a mensagem exata do bloqueio.
- Emergência fora do horário: contatar o setor responsável.

## A. Conflitos resolvidos com o cliente (28/11)
1. Horário permitido: **05:00 às 21:00 (Cuiabá)**.
2. Tanque: informação **editável** pelo gestor de frota. Usar agora Strada **58 L** e Oroch **45 L**.

## A. Ainda a confirmar
- As faixas de média são por combustível (como no manual) ou também por veículo?

## A. Uso no produto
- F14: estas 6 regras são o PADRÃO. O gestor de frota edita os valores na plataforma.
- A IA do WhatsApp avisa ANTES do bloqueio e explica o que fazer, usando este conhecimento.

Fonte: "CHECK_LIST_arag.pdf", enviado pelo usuário em 28/11/2026. Cliente confirmou em 28/11: é o formulário que usam. O cabeçalho traz outra marca (Case IH Araguaia Agrícola) porque é um grupo de empresas, mas tudo é Amazônia Máquinas.

## B. Parte A · Inspeção visual (semanal obrigatória)
1. Fotos externas obrigatórias: frente, lateral direita, lateral esquerda e traseira.
2. Foto do painel: hodômetro e nível de combustível.
3. Desenho do veículo: tocar na área com avaria (no papel é "marcar com círculo a área afetada") e escrever observações.
4. Itens com problema: marcar SÓ o que tem problema. Grupos:
   - Luzes e sinais: farol esquerdo e direito, pisca esquerdo e direito, lanterna esquerda e direita, luz de freio, luz de placa, buzina
   - Níveis e fluidos: óleo do motor, óleo hidráulico, água do parabrisa, fluido de freio, líquido de arrefecimento
   - Cabine e conforto: ar condicionado, retrovisor interno, esquerdo e direito, limpador de parabrisa, vidros laterais, parabrisa traseiro e dianteiro, vidros elétricos, rádio, estofamento dos bancos, tapetes, forro interno, cintos de segurança, limpeza interior e exterior
   - Segurança e ferramentas: macaco, chave de roda, estepe, triângulo, extintor, bateria, indicadores do painel
   - Documentos e cartões: documento do veículo, manual do carro, cartão seguro, cartão de abastecimento, cartão de estacionamento, GPS, chave de ignição
   - Outros: texto livre

## B. Parte B · Controle de utilização (por saída e retorno)
Filial, gestor, itinerário, finalidade, servidor responsável (pelo cadastro único), número de passageiros, saída (data, odômetro, horário), retorno (data, odômetro, horário), combustível na saída e na chegada (R, 1/4, 1/2, 3/4, cheio), declaração de devolução do veículo conforme vistoria (confirmação do condutor, com data).
- No produto: o "peguei" e o "devolvi" no WhatsApp preenchem a Parte B e o vínculo veículo x pessoa.

## B. Como o gestor gerencia (padrão editável)
Cria categorias de checklist (obrigatórios, situacionais) e define se cada categoria é obrigatória ou não. Liga ou desliga blocos e itens, muda a instrução de cada foto, as perguntas e os níveis, e define quais respostas pedem foto extra ou liberam o próximo passo.

## B. Depois do MVP
O próprio cliente cria novos checklists (manutenção, devolução, outros) e adiciona ou retira itens na plataforma.

## C. Foto certa para o campo (decisão 28/11)
- Ao criar ou editar um campo de foto, o gestor de frota envia fotos-MODELO (exemplo do que se espera).
- A IA compara a foto enviada com o modelo e reconhece se é a foto certa. Exemplo: o campo pede o hodômetro e a pessoa manda a foto do pneu. A IA recusa e pede de novo.
- A foto aprovada pela IA ainda passa pela revisão do gestor (R10).

## D. Prioridade 3 do cliente: documentação válida (28/11)
- É parte do CADASTRO (pessoa e veículo), NÃO do checklist.
- Opcional: o gestor liga ou desliga POR CADASTRO (por pessoa e por veículo), não de forma geral.
- CNH do condutor e CRLV do veículo têm data de vencimento e prazo de envio antes de vencer.
- Se vencer ou não for enviado no prazo: o CADASTRO É BLOQUEADO. A pessoa ainda pode enviar o documento para regularizar o quanto antes e liberar.
- A IA lê o documento, confere validade, nome (cadastro único) e placa (veículo). O gestor confirma.
- Futuro (F17b): avisar o gestor das CNHs que vencem no próximo mês e dar um aviso a mais 10 dias antes de vencer cada CNH.
- LGPD: CNH é dado pessoal. Mostrar mascarado, guardar só o necessário, declarar a finalidade e a retenção, registrar auditoria.
- Nível: Should (F17). O time pode subir para Must.
