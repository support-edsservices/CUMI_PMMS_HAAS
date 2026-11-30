import json
import os
import time
from datetime import datetime
import xml.etree.ElementTree as ET
from config import ONLINE_XML_DIR, ONLINE_JSON_DIR

WATCH_INTERVAL_SECONDS = 1  # Checks every 1s for newly updated XML files


def strip_ns(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag

def parse_mtconnect_xml_to_dict(sl_no: str, xml_content: str) -> dict:
    root = ET.fromstring(xml_content)

    parsed_data = {
        "sl_no": sl_no,
        "extracted_at": datetime.now().strftime("%d-%m-%YT%H:%M:%S"),
        "header": {},
        "device": {},
        "values": {},
        "components": {},
    }

    for elem in root.iter():
        tag_name = strip_ns(elem.tag)
        if tag_name == "Header":
            parsed_data["header"] = dict(elem.attrib)
        elif tag_name == "DeviceStream":
            parsed_data["device"] = dict(elem.attrib)

    for comp_stream in root.iter():
        if strip_ns(comp_stream.tag) != "ComponentStream":
            continue

        comp_name = comp_stream.attrib.get("name") or comp_stream.attrib.get("component", "Unknown")
        if comp_name not in parsed_data["components"]:
            parsed_data["components"][comp_name] = {}

        for category_node in comp_stream:
            category_name = strip_ns(category_node.tag)

            for item in category_node:
                item_tag = strip_ns(item.tag)
                item_name = item.attrib.get("name") or item.attrib.get("dataItemId") or item_tag
                data_item_id = item.attrib.get("dataItemId", "")
                timestamp = item.attrib.get("timestamp", "")

                if len(item) > 0:
                    alarms = []
                    for sub in item.iter():
                        if strip_ns(sub.tag) == "Alarm":
                            alarms.append({
                                "alarmNumber": sub.attrib.get("alarmNumber"),
                                "timestamp": sub.attrib.get("timestamp"),
                                "message": " ".join((sub.text or "").split()),
                            })
                    value = alarms if alarms else ET.tostring(item, encoding="unicode")
                else:
                    raw_text = (item.text or "").strip()
                    value = item_tag if (category_name == "Condition" and not raw_text) else raw_text

                parsed_data["values"][item_name] = value
                parsed_data["components"][comp_name][item_name] = {
                    "value": value,
                    "dataItemId": data_item_id,
                    "category": category_name,
                    "type": item_tag,
                    "timestamp": timestamp,
                }

    return parsed_data

def write_json_atomic(sl_no: str, data: dict) -> None:
    os.makedirs(ONLINE_JSON_DIR, exist_ok=True)
    target_path = os.path.join(ONLINE_JSON_DIR, f"{sl_no}.json")
    temp_path = os.path.join(ONLINE_JSON_DIR, f"{sl_no}.json.tmp")

    with open(temp_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=4)

    os.replace(temp_path, target_path)
    print(f"[JSON UPDATED] {target_path} ({datetime.now().strftime('%H:%M:%S')})")

def main() -> None:
    print(f"Watching '{ONLINE_XML_DIR}/' for updates -> Saving to '{ONLINE_JSON_DIR}/'...")
    last_processed_mtime: dict[str, float] = {}

    try:
        while True:
            if os.path.exists(ONLINE_XML_DIR):
                for filename in os.listdir(ONLINE_XML_DIR):
                    # Ignore .tmp files and non-XML files
                    if not filename.endswith(".xml"):
                        continue

                    xml_path = os.path.join(ONLINE_XML_DIR, filename)
                    sl_no = os.path.splitext(filename)[0]

                    try:
                        current_mtime = os.path.getmtime(xml_path)
                    except OSError:
                        continue

                    # Only parse if the XML file is new or modified since last check
                    if last_processed_mtime.get(filename) != current_mtime:
                        try:
                            with open(xml_path, "r", encoding="utf-8") as f:
                                xml_content = f.read()

                            parsed_dict = parse_mtconnect_xml_to_dict(sl_no, xml_content)
                            write_json_atomic(sl_no, parsed_dict)
                            last_processed_mtime[filename] = current_mtime

                        except (ET.ParseError, OSError) as e:
                            print(f"[ERROR] Failed processing {filename}: {e}")

            time.sleep(WATCH_INTERVAL_SECONDS)

    except KeyboardInterrupt:
        print("\nJSON Worker stopped.")

if __name__ == "__main__":
    main()