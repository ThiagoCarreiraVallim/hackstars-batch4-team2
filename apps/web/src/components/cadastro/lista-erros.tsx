/** Erros do formulário em lista, abaixo do título (protótipo v14). */
export function ListaErros({ erros }: { erros?: string[] }) {
  if (!erros?.length) return null;
  return (
    <ul
      role="alert"
      className="flex list-disc flex-col gap-1 rounded-lg bg-critico-suave py-3 pr-4 pl-8 text-sm font-semibold text-critico"
    >
      {erros.map((e) => (
        <li key={e}>{e}</li>
      ))}
    </ul>
  );
}
