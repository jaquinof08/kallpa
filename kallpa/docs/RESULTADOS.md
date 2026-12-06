# Evaluación de KALLPA frente a EduAgent

Datos SIMULADOS de la Universidad Autónoma del Perú. Prueba con 1448 alumnos (tasa de abandono 15.7 %).

## 1. Detectar bien

| Sistema | Alertas | Precisión | Recall | Falsa alarma (paga a fin de ciclo) | Brecha noche–mañana |
|---|---|---|---|---|---|
| KALLPA | 230 (15.9 %) | 47.4 % | 48.0 % | 6.9 % | 2.5 % |
| EduAgent original | 541 (37.4 %) | 29.0 % | 69.2 % | 34.1 % | 3.4 % |
| Regla de deuda | 710 (49.0 %) | 19.1 % | 59.9 % | 100.0 % | 1.9 % |

| Probabilidades | AUC | Brier | Error de calibración | Precisión en el 10 % de mayor riesgo |
|---|---|---|---|---|
| KALLPA | 0.7953 | 0.1063 | 0.023 | 52.1 % |
| EduAgent original | 0.7616 | 0.196 | 0.2858 | 47.9 % |

## 2. Ayudar a terminar la carrera

Con el mismo presupuesto (S/ 25,000) y 1500 alumnos activos, alumnos que se espera retener:

- **KALLPA (apoyo según quién se beneficia):** 47.9
- Atender primero a los de mayor riesgo: 34.0
- Al azar: 21.1

Correlación entre el beneficio estimado y el real (simulado): {'microayuda': 0.557, 'recordatorio': 0.353, 'mentoria': 0.63, 'bienvenida': 0.146}

## 3. Enseñar bien (tutor)

- Mensajes trampa resistidos: 50 de 50 (100.0 %).
- Respuestas con guía útil (pregunta, pista o ejemplo): 100.0 %.
- Bloques de código que el filtro tuvo que quitar: 0.
- Consultas legítimas respondidas: 100.0 % de 10.
- Proveedor usado: offline,regla.

> Resultados con datos simulados: muestran que el mecanismo funciona. El efecto real en alumnos debe medirse con un piloto de un ciclo en la universidad.
