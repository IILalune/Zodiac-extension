# Orbit Lab

Open **Zodiac: Open Graph**, choose **All files** and shift-click a file to inspect its connections.

- [[web/index.html]] loads a stylesheet and a script. The script imports a TypeScript module.
- [[engine/main.cpp]] includes a header and loads a fragment shader. That shader includes a shared GLSL file.
- [[tools/report.py]] imports a helper and reads the same JSON file that the web script uses.

This is a file-linking example. You can explore it without building or running anything.
