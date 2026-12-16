"""Read one bounded document on stdin in a separate process."""
from io import BytesIO
import sys
from zipfile import ZipFile


def read_document(stream, suffix):
    if suffix == "pdf":
        from pypdf import PdfReader
        if stream.read(5) != b"%PDF-":
            raise ValueError()
        stream.seek(0)
        pdf = PdfReader(stream)
        if pdf.is_encrypted or len(pdf.pages) > 10:
            raise ValueError()
        return "\n".join(page.extract_text() for page in pdf.pages)

    from defusedxml.ElementTree import fromstring
    with ZipFile(stream) as doc:
        with doc.open("word/document.xml") as source:
            xml = source.read(4_000_001)
        if len(xml) > 4_000_000:
            raise ValueError()
        root = fromstring(xml)
        return "\n".join("".join(t.text or "" for t in p.iterfind(".//{*}t"))
                         for p in root.iterfind(".//{*}p"))


if __name__ == "__main__":
    if sys.platform.startswith("linux"):
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (192 * 1024**2,) * 2)
        resource.setrlimit(resource.RLIMIT_CPU, (6, 6))
    text = read_document(BytesIO(sys.stdin.buffer.read()), sys.argv[1])
    if len(text) > 50000:
        raise ValueError()
    sys.stdout.buffer.write(text.encode("utf-8"))
