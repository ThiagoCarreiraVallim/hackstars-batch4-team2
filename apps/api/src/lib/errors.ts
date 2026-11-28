/** Erro com status HTTP, tratado pelo middleware de erros. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
