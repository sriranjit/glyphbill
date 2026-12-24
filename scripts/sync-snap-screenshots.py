#!/snap/snapcraft/current/bin/python3
"""Sync GlyphBill icon & screenshots to the Ubuntu Snap Store (App Center).

Uses Snapcraft's StoreClientCLI (authenticating via SNAPCRAFT_STORE_CREDENTIALS)
to PUT icon + screenshots to /dev/api/snaps/<snap_id>/binary-metadata.
"""

import glob
import hashlib
import json
import os
import sys

from craft_cli import EmitterMode, emit
from snapcraft.store import StoreClientCLI, constants


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    snap_name = sys.argv[1] if len(sys.argv) > 1 else "glyphbill"
    icon_path = sys.argv[2] if len(sys.argv) > 2 else "snap/gui/icon.png"
    shots_dir = sys.argv[3] if len(sys.argv) > 3 else "snap/screenshots"

    shot_paths = sorted(glob.glob(os.path.join(shots_dir, "*.png")))
    if not shot_paths:
        print(f"No PNG screenshots found in {shots_dir}")
        return 1

    emit.init(EmitterMode.BRIEF, "snapcraft", "Syncing Snap Store media")
    client = StoreClientCLI()

    account_info = client.get_account_info()
    snap_id = account_info["snaps"][constants.DEFAULT_SERIES][snap_name]["snap-id"]
    print(f"Found snap '{snap_name}' (snap_id={snap_id})")

    base_url = client._base_url
    url = f"{base_url}/dev/api/snaps/{snap_id}/binary-metadata"

    resp = client.request("GET", url, headers={"Accept": "application/json"})
    resp.raise_for_status()
    existing = resp.json()
    existing_icons = [m for m in existing if m.get("type") == "icon"]
    print(f"Current store media: {len(existing)} item(s)")

    updated_info = []
    open_files = []
    files_payload = {}

    try:
        if os.path.isfile(icon_path):
            icon_hash = sha256_file(icon_path)
            if existing_icons and existing_icons[0].get("hash") == icon_hash:
                updated_info.append(existing_icons[0])
                print(f"Keeping existing icon (hash={icon_hash[:12]}...)")
            else:
                fh = open(icon_path, "rb")
                open_files.append(fh)
                files_payload["icon"] = (os.path.basename(icon_path), fh, "image/png")
                updated_info.append({
                    "type": "icon",
                    "hash": icon_hash,
                    "key": "icon",
                    "filename": os.path.basename(icon_path),
                })
                print(f"Uploading icon: {icon_path}")
        elif existing_icons:
            updated_info.append(existing_icons[0])

        for idx, sp in enumerate(shot_paths[:5]):
            key = f"screenshot{idx}"
            shash = sha256_file(sp)
            fh = open(sp, "rb")
            open_files.append(fh)
            files_payload[key] = (os.path.basename(sp), fh, "image/png")
            updated_info.append({
                "type": "screenshot",
                "hash": shash,
                "key": key,
                "filename": os.path.basename(sp),
            })
            print(f"Uploading {key}: {os.path.basename(sp)} (sha256={shash[:12]}...)")

        put_resp = client.request(
            "PUT",
            url,
            data={"info": json.dumps(updated_info)},
            files=files_payload,
            headers={"Accept": "application/json"},
        )
        put_resp.raise_for_status()
        print(f"Snap Store binary-metadata PUT succeeded (HTTP {put_resp.status_code})")

        verify_resp = client.request("GET", url, headers={"Accept": "application/json"})
        verify_resp.raise_for_status()
        final_media = verify_resp.json()
        print(f"Verified store media ({len(final_media)} items):")
        for m in final_media:
            print(f"  - [{m.get('type')}] {m.get('url')}")
    finally:
        for fh in open_files:
            try:
                fh.close()
            except Exception:
                pass
        emit.ended_ok()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
