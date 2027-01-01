import asyncio
import json
import sys

import websockets

TOKEN = sys.argv[1]
URL = f"ws://127.0.0.1:8000/ws?topic=ambulances&token={TOKEN}"

async def main():
    async with websockets.connect(URL) as ws:
        for i in range(5):
            msg = await asyncio.wait_for(ws.recv(), timeout=10)
            data = json.loads(msg)
            print(json.dumps(data, indent=2))
            if i >= 4:
                break

asyncio.run(main())