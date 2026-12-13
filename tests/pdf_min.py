"""PDF mínimo y válido para las pruebas (sin librerías externas ni imports de kallpa: lo usan también las pruebas de navegador)."""
import zlib


def _pdf(paginas: list[str], comprimir=False) -> bytes:
    """Un PDF mínimo y válido con una línea de texto por renglón, sin librerías externas."""
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", None,
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"]
    kids = []
    for texto in paginas:
        lines = "".join(f"({ln.replace('(', '').replace(')', '')}) Tj T* " for ln in texto.split("\n"))
        stream = f"BT /F1 11 Tf 14 TL 50 780 Td {lines}ET".encode("latin-1")
        extra = ""
        if comprimir:
            stream, extra = zlib.compress(stream), " /Filter /FlateDecode"
        objs.append(f"<< /Length {len(stream)}{extra} >>".encode("latin-1") + b"\nstream\n" + stream + b"\nendstream")
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents {len(objs)} 0 R "
                    "/Resources << /Font << /F1 3 0 R >> >> >>")
        kids.append(f"{len(objs)} 0 R")
    objs[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>"
    out, offs = bytearray(b"%PDF-1.4\n"), []
    for i, o in enumerate(objs, start=1):
        offs.append(len(out))
        body = o if isinstance(o, bytes) else o.encode("latin-1")
        out += f"{i} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += "".join(f"{x:010d} 00000 n \n" for x in offs).encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)

