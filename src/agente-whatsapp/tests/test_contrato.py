from datetime import UTC, datetime

from agente_whatsapp.config import Settings
from agente_whatsapp.contrato import MensagemRecebida


def test_mensagem_minima():
    msg = MensagemRecebida(numero="5566999990000", id_mensagem="abc", recebida_em=datetime.now(UTC))
    assert msg.texto == ""
    assert msg.midia is None


def test_numeros_permitidos():
    s = Settings(numeros_permitidos=" 5566999990000, ,5565988887777")
    assert s.lista_numeros_permitidos == {"5566999990000", "5565988887777"}
