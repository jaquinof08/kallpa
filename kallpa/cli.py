"""Comandos: python -m kallpa.cli [train | evaluate | seed | serve | create-user | check]"""
from __future__ import annotations

import argparse
import getpass
import json
import logging
import os


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    p = argparse.ArgumentParser(prog="kallpa")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("train", help="Generar datos simulados y entrenar los modelos")
    ev = sub.add_parser("evaluate", help="Comparar con EduAgent y evaluar el tutor")
    ev.add_argument("--sin-tutor", action="store_true")
    ev.add_argument("--tutor-con-ia", action="store_true", help="Medir el tutor con Groq/Ollama (usa tu clave)")
    sd = sub.add_parser("seed", help="Cargar alumnos y casos en la base de datos")
    sd.add_argument("--force", action="store_true")
    sv = sub.add_parser("serve", help="Levantar la página en tu PC")
    sv.add_argument("--port", type=int, default=8000)
    cu = sub.add_parser("create-user", help="Crear un usuario (pide la contraseña sin mostrarla)")
    cu.add_argument("username")
    cu.add_argument("role", choices=["alumno", "consejero", "docente", "admin"])
    cu.add_argument("--estudiante-id")
    cm = sub.add_parser("compare-models", help="Comparar el tutor con Groq, Ollama y sin IA")
    cm.add_argument("--providers", default="groq,ollama,offline")
    tr = sub.add_parser("evaluate-tutor-real", help="Medir el tutor con errores reales de alumnos (benchmark)")
    tr.add_argument("--con-ia", action="store_true", help="Usar Groq (necesita GROQ_API_KEY)")
    sub.add_parser("check", help="Revisar la configuración sin mostrar secretos")
    args = p.parse_args()

    if args.cmd == "train":
        from kallpa import pipeline
        print(json.dumps(pipeline.train(), indent=2))
    elif args.cmd == "evaluate":
        from kallpa.eval import compare
        report = compare.run(include_tutor=not args.sin_tutor, tutor_with_ai=args.tutor_con_ia)
        print(compare.to_markdown(report))
    elif args.cmd == "evaluate-tutor-real":
        from kallpa.config import get_settings
        from kallpa.eval import socratico
        print(json.dumps(socratico.run(get_settings().provider_chain() if args.con_ia else ["offline"]),
                         ensure_ascii=False, indent=2))
    elif args.cmd == "seed":
        from kallpa import pipeline
        print(pipeline.seed_database(force=args.force))
    elif args.cmd == "serve":
        import uvicorn
        uvicorn.run("kallpa.web.app:app", host="127.0.0.1", port=args.port)
    elif args.cmd == "create-user":
        from sqlalchemy import select

        from kallpa import db
        from kallpa.web.security import hash_password
        pwd = getpass.getpass("Contraseña (mínimo 12 caracteres): ")
        db.init()
        with db.session() as s:
            if s.scalar(select(db.User).where(db.User.username == args.username)):
                raise SystemExit("Ese usuario ya existe.")
            s.add(db.User(username=args.username, role=args.role, password_hash=hash_password(pwd),
                          estudiante_id=args.estudiante_id))
            db.audit(s, "cli", "crear_usuario", args.username, {"rol": args.role})
            s.commit()
        print("Usuario creado.")
    elif args.cmd == "compare-models":
        from kallpa.eval import compare
        print(compare.compare_models([x.strip() for x in args.providers.split(",") if x.strip()]))
    elif args.cmd == "check":
        from kallpa.config import get_settings
        s = get_settings()
        print(json.dumps({
            "entorno": s.env, "proveedores": s.provider_chain(),
            "groq_api_key": "definida" if s.groq_api_key else "FALTA",
            "base_de_datos": s.database_url.split("://")[0],
            "contraseña_demo": "ok" if len(s.demo_password) >= 12 else "FALTA o es corta (mín. 12)",
            "hosts_permitidos": s.allowed_hosts,
            "archivo_.env_presente": os.path.isfile(".env"),
        }, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
