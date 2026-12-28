import json
def describe(text):
    return json.loads(text)["name"]
