"""Enrutador del chat (corrige el de EduAgent).

Orden fijo: 1) bienestar por reglas (siempre primero), 2) código o errores → tutor,
3) clasificador de intención entrenado con frases de ejemplo, 4) si duda, pregunta en vez de adivinar.
"""
from __future__ import annotations

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import FeatureUnion, make_pipeline

from kallpa.chat import wellbeing
from kallpa.retriever import normalize
from kallpa.tutor import guards

EXAMPLES = {
    "tutor": [
        "cómo hago un bucle for", "no entiendo las listas en python", "mi código da error", "qué es una función",
        "cómo sumo los números pares", "me sale IndexError", "ayúdame con mi ejercicio de programación",
        "cómo uso un diccionario", "qué significa return", "mi while no termina", "cómo convierto texto a número",
        "tengo un error de sintaxis", "explícame los condicionales", "hazme la tarea de python",
        "dame el código del ejercicio", "cómo recorro una cadena", "para qué sirve range",
        "no me sale el programa", "cómo leo un traceback", "qué es una variable", "cómo uso split",
        "tengo duda del laboratorio de programación", "cómo cuento las vocales de una palabra",
    ],
    "tramites": [
        "cuándo es la pre-matrícula", "cómo pido fraccionamiento", "qué es una microayuda", "hasta cuándo puedo retirarme de un curso",
        "cómo reservo mi matrícula", "tengo una deuda del ciclo anterior", "cómo pago mis cuotas",
        "qué becas hay", "cómo pido una mentoría", "dónde pido cita con psicopedagogía", "puedo matricularme si debo",
        "cuántas cuotas tiene el ciclo", "qué pasa si pago a fin de ciclo", "cómo me retiro de un curso",
        "requisitos para matricularme", "qué es beca permanencia", "cómo funciona la tutoría", "dónde queda bienestar",
        "quiero dejar de estudiar un ciclo sin perder mi vacante", "plazo de fraccionamiento",
    ],
    "avance": [
        "cuántos créditos me faltan", "cómo voy en la carrera", "cuál es mi avance", "qué me falta para terminar",
        "mis pendientes", "tengo trámites pendientes", "cuánto me falta para egresar", "mi situación académica",
        "en qué ciclo estoy", "qué tengo que hacer esta semana", "mis recordatorios", "ver mi progreso",
    ],
    "saludo": [
        "hola", "buenas", "buenos días", "gracias", "qué puedes hacer", "ayuda", "quién eres", "hola kallpa",
        "muchas gracias", "buenas noches", "cómo funcionas", "chau",
    ],
}
THRESHOLD = 0.45


class Router:
    def __init__(self):
        texts, labels = [], []
        for label, phrases in EXAMPLES.items():
            texts += phrases
            labels += [label] * len(phrases)
        features = FeatureUnion([
            ("w", TfidfVectorizer(preprocessor=normalize, ngram_range=(1, 2), sublinear_tf=True)),
            ("c", TfidfVectorizer(preprocessor=normalize, analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)),
        ])
        self.model = make_pipeline(features, LogisticRegression(C=8.0, max_iter=2000))
        self.model.fit(texts, labels)

    def route(self, text: str) -> tuple[str, float, str]:
        """Devuelve (agente, confianza, método)."""
        level = wellbeing.check(text)
        if level:
            return "bienestar", 1.0, "regla"
        if guards.looks_like_code(text) or guards.error_type(text):
            return "tutor", 1.0, "regla"
        proba = self.model.predict_proba([text])[0]
        best = int(proba.argmax())
        label, conf = str(self.model.classes_[best]), float(proba[best])
        if conf < THRESHOLD:
            return "aclarar", conf, "clasificador"
        return label, conf, "clasificador"
