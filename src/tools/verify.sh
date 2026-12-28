#!/bin/bash
set -e
cd "$(dirname "$0")/../.."
root=$(mktemp -d)
echo "$root"
cp -R examples/Notebook "$root/sample"
mkdir -p "$root/sample/sub/.private" "$root/sample/.obsidian"
echo '[[Overview]] #test' > "$root/sample/sub/.private/Inside.md"
echo '[[Overview]]' > "$root/sample/.dot.md"
echo '{}' > "$root/sample/.obsidian/hiddenConfig.json"
echo '{"newLinkFormat":"absolute","newFileLocation":"folder","newFileFolderPath":"Inbox"}' > "$root/sample/.obsidian/app.json"
echo '{"showTags":true,"showArrow":true}' > "$root/sample/.obsidian/graph.json"
mkdir -p "$root/sample/Inbox"
echo 'Test #engineering' > "$root/sample/Inbox/More.md"
cp -R examples/Orbit-Lineage "$root/sample/Orbit-Classes"
cp -R examples/Orbit-Lab "$root/sample/Orbit-Lab"
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir="$root/profile" --extensions-dir="$root/extensions" --install-extension "$PWD/zodiac-2.2.6.vsix"
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir="$root/profile" --extensions-dir="$root/extensions" --disable-workspace-trust --disable-updates --skip-welcome --skip-release-notes --extensionDevelopmentPath="$root/extensions/local-workbench.code-orbit-2.2.6" --extensionTestsPath="$PWD/src/tests/integration.test.js" "$root/sample"
