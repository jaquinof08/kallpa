"""Revisión del código del alumno: «aquí sí, por aquí no».

Lee el código con `ast` (NUNCA lo ejecuta) y encuentra hechos concretos con número de línea:
lo que ya está bien y dónde mirar. Como son reglas fijas, no inventa nada (a diferencia de la IA),
y no escribe la corrección: describe el problema y, hasta la pregunta guía (paso 3) solo hace una pregunta.
"""
from __future__ import annotations

import ast
from dataclasses import dataclass


@dataclass
class Finding:
    linea: int
    tipo: str          # "bien" | "revisar"
    pregunta: str      # pasos 1-3: señala el lugar y pregunta
    explicacion: str   # paso 4+: dice qué pasa (sin la corrección)

    def texto(self, level: int) -> str:
        return self.pregunta if (self.tipo == "revisar" and level <= 3) else self.explicacion

    def as_dict(self, level: int) -> dict:
        return {"linea": self.linea, "tipo": self.tipo, "texto": self.texto(level)}


_EMPTY = (ast.Constant, ast.List, ast.Dict, ast.Tuple, ast.Set)


def _names_in(node: ast.AST) -> set[str]:
    return {n.id for n in ast.walk(node) if isinstance(n, ast.Name)}


def _assigned_name(stmt: ast.stmt) -> str | None:
    if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1 and isinstance(stmt.targets[0], ast.Name):
        return stmt.targets[0].id
    return None


def _is_initial_value(value: ast.AST) -> bool:
    if isinstance(value, ast.Constant):
        return value.value in (0, 0.0, "", 1, None, False, True)
    if isinstance(value, (ast.List, ast.Dict, ast.Set, ast.Tuple)):
        return not getattr(value, "elts", None) and not getattr(value, "keys", None)
    return False


def _loop_body_stmts(loop: ast.For | ast.While) -> list[ast.stmt]:
    """Sentencias que se repiten en cada vuelta (sin entrar en funciones internas)."""
    out: list[ast.stmt] = []
    stack = list(loop.body)
    while stack:
        st = stack.pop(0)
        out.append(st)
        for field in ("body", "orelse"):
            if isinstance(st, (ast.If, ast.For, ast.While, ast.With, ast.Try)) and hasattr(st, field):
                stack.extend(getattr(st, field))
    return out


def _accumulated(stmts: list[ast.stmt]) -> set[str]:
    acc = set()
    for st in stmts:
        if isinstance(st, ast.AugAssign) and isinstance(st.target, ast.Name):
            acc.add(st.target.id)
        if isinstance(st, ast.Expr) and isinstance(st.value, ast.Call):
            f = st.value.func
            if isinstance(f, ast.Attribute) and f.attr in ("append", "add", "extend") and isinstance(f.value, ast.Name):
                acc.add(f.value.id)
    return acc


def review(code: str) -> list[Finding]:
    """Devuelve hallazgos ordenados por línea. Lista vacía si el código no se puede leer o es muy largo."""
    code = (code or "").strip("\n")
    if not code.strip() or len(code) > 4000:
        return []
    try:
        tree = ast.parse(code)
    except (SyntaxError, ValueError, RecursionError, MemoryError):
        return []

    found: list[Finding] = []
    seen: set[tuple[int, str]] = set()

    def add(f: Finding) -> None:
        key = (f.linea, f.tipo + f.explicacion[:30])
        if key not in seen:
            seen.add(key)
            found.append(f)

    funcs = [n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef)]
    for fn in funcs:
        params = [a.arg for a in fn.args.args]
        if params:
            add(Finding(fn.lineno, "bien", "", f"Defines la función `{fn.name}` y recibe "
                        f"{'el dato' if len(params) == 1 else 'los datos'} como parámetro: así sirve para cualquier dato que le pases."))
        own = [n for n in ast.walk(fn) if n is not fn]
        returns = [n for n in own if isinstance(n, ast.Return) and n.value is not None]
        prints = [n for n in own if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "print"]
        fn_acc = _accumulated([n for n in own if isinstance(n, ast.stmt)])
        prints = [p for p in prints if any(isinstance(a, ast.Name) and a.id in fn_acc for a in p.args)]
        if prints and not returns:
            p = prints[0]
            add(Finding(p.lineno, "revisar",
                        f"Mira la línea {p.lineno}: ¿quien llame a `{fn.name}` podrá usar ese resultado después?",
                        f"En la línea {p.lineno} muestras el resultado con `print`, pero la función no lo devuelve "
                        "con `return`. Mostrar no es lo mismo que devolver: quien la llame recibirá `None`."))
        for stmt in fn.body:  # el parámetro se pisa con datos fijos
            name = _assigned_name(stmt)
            if name in params and isinstance(stmt.value, (ast.List, ast.Constant, ast.Dict)) and not _is_initial_value(stmt.value):
                add(Finding(stmt.lineno, "revisar",
                            f"Mira la línea {stmt.lineno}: ¿qué pasa con la `{name}` que te mandaron al llamar la función?",
                            f"En la línea {stmt.lineno} reemplazas el parámetro `{name}` por datos fijos, así la "
                            "función ignora lo que recibe."))
        loops = [n for n in fn.body if isinstance(n, (ast.For, ast.While))]
        if loops:
            first = loops[0]
            for stmt in fn.body:
                name = _assigned_name(stmt)
                if stmt.lineno < first.lineno and name in fn_acc and _is_initial_value(stmt.value):
                    add(Finding(stmt.lineno, "bien", "", f"En la línea {stmt.lineno} le das a `{name}` su valor inicial "
                                "ANTES del bucle: así no se pierde lo acumulado."))
            for stmt in fn.body:
                if isinstance(stmt, ast.Return) and stmt.value is not None and stmt.lineno > first.lineno:
                    add(Finding(stmt.lineno, "bien", "", f"El `return` de la línea {stmt.lineno} está después del bucle: "
                                "devuelves el resultado cuando ya revisaste todo."))
        # Usar una variable antes de darle valor (p. ej. `total += n` sin `total = 0`)
        assigned = set(params)
        for st in sorted((n for n in own if isinstance(n, (ast.Assign, ast.AugAssign, ast.For))), key=lambda n: n.lineno):
            if isinstance(st, ast.AugAssign) and isinstance(st.target, ast.Name) and st.target.id not in assigned:
                add(Finding(st.lineno, "revisar",
                            f"Mira la línea {st.lineno}: ¿cuánto vale `{st.target.id}` la primera vez que llegas ahí?",
                            f"En la línea {st.lineno} sumas a `{st.target.id}`, pero nunca le diste un valor inicial antes "
                            "del bucle. Python no sabe desde dónde empezar."))
                assigned.add(st.target.id)
            elif isinstance(st, ast.Assign):
                assigned |= {t.id for t in st.targets if isinstance(t, ast.Name)}
            elif isinstance(st, ast.For):
                assigned |= _names_in(st.target)

    for loop in [n for n in ast.walk(tree) if isinstance(n, (ast.For, ast.While))]:
        body = _loop_body_stmts(loop)
        acc = _accumulated(body)
        # Acumulador que se reinicia dentro del bucle
        for st in body:
            name = _assigned_name(st)
            if name and name in acc and _is_initial_value(st.value):
                add(Finding(st.lineno, "revisar",
                            f"Mira la línea {st.lineno}: ¿cuántas veces se ejecuta esa línea?",
                            f"La línea {st.lineno} vuelve a poner `{name}` en su valor inicial en CADA vuelta del bucle, "
                            "así se pierde lo que ibas acumulando."))
        # Return directo dentro del bucle (no dentro de un if): termina en la primera vuelta
        for st in loop.body:
            if isinstance(st, ast.Return):
                add(Finding(st.lineno, "revisar",
                            f"Mira la línea {st.lineno}: ¿cuántas vueltas da tu bucle antes de llegar ahí?",
                            f"El `return` de la línea {st.lineno} está dentro del bucle: la función termina en la "
                            "primera vuelta y no revisa el resto."))
        if isinstance(loop, ast.For):
            loop_vars = _names_in(loop.target)
            used = set().union(*(_names_in(s) for s in loop.body)) if loop.body else set()
            iter_names = _names_in(loop.iter)
            for st in body:  # se suma la lista entera en vez del elemento
                if (isinstance(st, ast.AugAssign) and isinstance(st.value, ast.Name)
                        and st.value.id in iter_names and not (loop_vars & used)):
                    add(Finding(st.lineno, "revisar",
                                f"Mira la línea {st.lineno}: ¿qué representa `{st.value.id}` y qué representa "
                                f"`{next(iter(loop_vars))}`?",
                                f"En la línea {st.lineno} usas `{st.value.id}` (toda la colección) en lugar del elemento "
                                "de cada vuelta."))
            # range(len(x) + 1): se sale de la lista
            it = loop.iter
            if (isinstance(it, ast.Call) and isinstance(it.func, ast.Name) and it.func.id == "range" and it.args
                    and isinstance(it.args[-1], ast.BinOp) and isinstance(it.args[-1].op, ast.Add)
                    and isinstance(it.args[-1].left, ast.Call) and getattr(it.args[-1].left.func, "id", "") == "len"):
                add(Finding(loop.lineno, "revisar",
                            f"Mira la línea {loop.lineno}: ¿cuál es la última posición válida de la lista?",
                            f"En la línea {loop.lineno} el rango llega una posición más allá del final de la lista: en la "
                            "última vuelta aparecerá un IndexError."))
            # Modificar la lista mientras se recorre
            for st in body:
                call = st.value if isinstance(st, ast.Expr) else None
                if (isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute)
                        and call.func.attr in ("remove", "append", "insert", "pop")
                        and isinstance(call.func.value, ast.Name) and call.func.value.id in iter_names):
                    add(Finding(st.lineno, "revisar",
                                f"Mira la línea {st.lineno}: ¿qué le pasa a la lista que estás recorriendo?",
                                f"En la línea {st.lineno} cambias la misma lista que el `for` está recorriendo; "
                                "eso hace que se salte o repita elementos."))
            # Lo que va bien en el bucle
            if acc and not any(f.tipo == "revisar" and f.linea in {s.lineno for s in body} for f in found):
                name = sorted(acc)[0]
                add(Finding(loop.lineno, "bien", "", f"El bucle de la línea {loop.lineno} recorre los datos y va "
                            f"acumulando en `{name}`: esa es la idea correcta."))

    for node in ast.walk(tree):  # paridad / divisibilidad bien planteada
        if (isinstance(node, ast.BinOp) and isinstance(node.op, ast.Mod)
                and isinstance(node.right, ast.Constant) and node.right.value == 2):
            add(Finding(node.lineno, "bien", "", f"En la línea {node.lineno} usas `% 2` para saber si un número es "
                        "par o impar: bien."))
            break

    found.sort(key=lambda f: (f.linea, f.tipo != "revisar"))
    return found[:6]
