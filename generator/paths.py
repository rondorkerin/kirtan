"""Where the generator reads and writes."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'build'            # scratch stems, not committed
APP = ROOT / 'public'
MODEL = OUT / 'ne_NP-google-medium.onnx'
OUT.mkdir(exist_ok=True)
