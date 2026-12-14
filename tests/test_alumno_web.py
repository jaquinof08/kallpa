"""Lo que la web del alumno necesita: medidas, pedidos de apoyo y volver a empezar con el tutor."""
from conftest import H, login


def _resumen(client):
    return client.get("/api/alumno/resumen", headers=H).json()


def _pedir(client, apoyo, pedir=True):
    return client.post("/api/alumno/apoyos", json={"apoyo": apoyo, "pedir": pedir}, headers=H)


def test_resumen_trae_semana_y_medidas(client):
    login(client, "alumno3")
    r = _resumen(client)
    assert r["semana"] == 8 and r["primer_ciclo"] is True
    assert [m["nombre"] for m in r["medidas"]] == ["Asistencia", "Entregas"]
    assert all(0 <= m["ahora"] <= 100 and 0 <= m["costumbre"] <= 100 for m in r["medidas"])


def test_pedir_y_cancelar_un_apoyo(client):
    login(client, "alumno1")
    assert _pedir(client, "mentoria").status_code == 200
    assert _pedir(client, "mentoria").status_code == 200      # pedir dos veces no duplica
    _pedir(client, "orientacion")
    _pedir(client, "orientacion", pedir=False)
    r = _resumen(client)
    assert r["apoyos_pedidos"] == ["mentoria"]
    login(client, "consejero1")
    mios = [d for d in client.get("/api/consejero/derivaciones", headers=H).json()
            if d["nivel"] == "apoyo" and d["estudiante_id"] == r["estudiante_id"]]
    assert [d["motivo"] for d in mios] == ["Pide una mentoría"]
    client.post(f"/api/consejero/derivaciones/{mios[0]['id']}/atender", json={}, headers=H)
    login(client, "alumno1")
    assert _resumen(client)["apoyos_pedidos"] == []


def test_pedir_apoyo_valida_rol_y_nombre(client):
    login(client, "consejero1")
    assert _pedir(client, "mentoria").status_code == 403
    login(client, "alumno1")
    assert _pedir(client, "dinero").status_code == 422


def test_tutor_empieza_otro_ejercicio(client):
    login(client, "alumno2")
    curso = client.get("/api/cursos", headers=H).json()[0]["id"]

    def decir(texto):
        return client.post("/api/tutor/chat", json={"curso_id": curso, "mensaje": texto, "codigo": ""}, headers=H).json()["nivel"]
    decir("Tengo que sumar los números pares de una lista, ¿cómo empiezo?")
    assert decir("dame una pista") > 1
    assert client.post("/api/tutor/nuevo", json={"curso_id": curso}, headers=H).status_code == 200
    assert decir("Tengo que sumar los números pares de una lista, ¿cómo empiezo?") == 1


def test_casos_traen_la_medida_que_mas_bajo(client):
    login(client, "consejero1")
    casos = client.get("/api/consejero/casos?limite=20", headers=H).json()["casos"]
    medidas = [c["medida"] for c in casos if c["medida"]]
    assert medidas and all(m["costumbre"] - m["ahora"] >= 4 for m in medidas)
