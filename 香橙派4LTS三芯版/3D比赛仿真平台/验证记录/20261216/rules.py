from pathlib import Path
try:
 import fitz
 doc=fitz.open(next(Path('赛题').glob('*.pdf')))
 text=''.join(doc[i].get_text() for i in range(3,8))
except ImportError:
 from pypdf import PdfReader
 doc=PdfReader(next(Path('赛题').glob('*.pdf')))
 text=''.join(doc.pages[i].extract_text() for i in range(3,8))
print('\n'.join(s for s in text.splitlines() if any(a in s for a in ('得分','静止','压线','推动','棋子','加赛'))))
