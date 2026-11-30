import os
import time
from datetime import datetime
import requests
from config import (
    MACHINES_CONFIG,
    ONLINE_XML_DIR,
    HISTORY_DIR,
    POLL_INTERVAL_SECONDS,
    REQUEST_TIMEOUT_SECONDS,
)

def fetch_xml(url: str) -> str | None:
    try:
        response = requests.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
        response.raise_for_status()
        return response.text
    except requests.exceptions.RequestException as e:
        print(f"[ERROR] Failed to fetch {url} -> {e}")
        return None

def save_online_xml(sl_no: str, xml_content: str) -> None:
    """Atomically replaces Online/<SL.NO>.xml so the JSON worker never reads a partial file."""
    os.makedirs(ONLINE_XML_DIR, exist_ok=True)
    target_path = os.path.join(ONLINE_XML_DIR, f"{sl_no}.xml")
    temp_path = os.path.join(ONLINE_XML_DIR, f"{sl_no}.xml.tmp")

    with open(temp_path, "w", encoding="utf-8") as f:
        f.write(xml_content)

    os.replace(temp_path, target_path)
    print(f"[ONLINE]  Updated: {target_path}")

def save_history_xml(sl_no: str, path_name: str, timestamp_str: str, xml_content: str) -> None:
    """Creates a new timestamped XML file inside RecordHistory/<SL.NO>/<PathName>/."""
    folder_label = path_name.capitalize()
    target_dir = os.path.join(HISTORY_DIR, sl_no, folder_label)
    os.makedirs(target_dir, exist_ok=True)

    file_path = os.path.join(target_dir, f"{timestamp_str}.xml")
    with open(file_path, "w", encoding="utf-8") as f:
        f.write(xml_content)

    print(f"[HISTORY] Saved:   {file_path}")

def process_machines() -> None:
    timestamp_str = datetime.now().strftime("%d-%m-%YT%H-%M-%S")

    for machine in MACHINES_CONFIG:
        sl_no = str(machine.get("SL.NO", "")).strip()
        ip = str(machine.get("IP", "")).strip()
        port = machine.get("PORT", 8082)
        history_paths = machine.get("paths", [])
        online_paths = machine.get("onlinePath", ["current"])

        if not sl_no or not ip:
            continue

        base_url = f"http://{ip}:{port}"
        fetched_cache = {}

        # 1. Fetch & Replace Online XML
        for o_path in online_paths:
            xml_data = fetch_xml(f"{base_url}/{o_path}")
            if xml_data:
                fetched_cache[o_path] = xml_data
                save_online_xml(sl_no, xml_data)

        # 2. Fetch & Append History XML
        for h_path in history_paths:
            xml_data = fetched_cache.get(h_path) or fetch_xml(f"{base_url}/{h_path}")
            if xml_data:
                save_history_xml(sl_no, h_path, timestamp_str, xml_data)

def main() -> None:
    print(f"XML Collector started (Interval: {POLL_INTERVAL_SECONDS}s)...")
    try:
        while True:
            cycle_start = time.time()
            print(f"\n--- Poll Cycle: {datetime.now().strftime('%d-%m-%Y %H:%M:%S')} ---")
            process_machines()

            elapsed = time.time() - cycle_start
            time.sleep(max(0, POLL_INTERVAL_SECONDS - elapsed))
    except KeyboardInterrupt:
        print("\nXML Collector stopped.")

if __name__ == "__main__":
    main()