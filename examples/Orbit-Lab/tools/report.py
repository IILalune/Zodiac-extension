from pathlib import Path
from helpers import describe
config = Path(__file__).parent / "../config/scene.json"
print(describe(config.read_text()))
