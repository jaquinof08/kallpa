export function bajar(b: Blob, nombre: string) {
  const url = URL.createObjectURL(b);
  Object.assign(document.createElement("a"), { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** Separado por punto y coma y con marca UTF-8, para que Excel en español lo abra bien. */
export const bajarCsv = (nombre: string, filas: string[][]) => bajar(new Blob(["﻿" + filas.map((f) => f.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }), nombre);
