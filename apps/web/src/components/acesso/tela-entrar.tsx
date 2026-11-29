// Conteúdo do /entrar: login por celular (#56) e, no modo demonstração (#71), a caixa de
// contas de teste logo abaixo, no mesmo caminho do "Equipe administrativa" (/login).
import { ContasTeste } from './contas-teste';
import { FormCelular } from './form-celular';
import { LoginDividido } from './login-dividido';

export function TelaEntrar({ contasTeste }: { contasTeste: boolean }) {
  return (
    <LoginDividido>
      {contasTeste ? (
        <div className="flex flex-col gap-4">
          <FormCelular />
          <ContasTeste />
        </div>
      ) : (
        <FormCelular />
      )}
    </LoginDividido>
  );
}
