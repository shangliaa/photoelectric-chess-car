from pathlib import Path
import asyncio, edge_tts

HERE = Path(__file__).resolve().parent
OUT = HERE / 'audio'
OUT.mkdir(exist_ok=True)

async def main():
    lines = (HERE / 'script.txt').read_text(encoding='utf-8').splitlines()
    sem = asyncio.Semaphore(4)

    async def one(i, text):
        path = OUT / f'{i:02d}.mp3'
        if path.exists() and path.stat().st_size > 1000:
            return
        async with sem:
            for k in range(5):
                try:
                    await edge_tts.Communicate(text, 'zh-CN-XiaoxiaoNeural', rate='+15%').save(str(path))
                    print(i, flush=True)
                    return
                except Exception as e:
                    print('retry', i, e, flush=True)
                    await asyncio.sleep(1.5)

    await asyncio.gather(*(one(i, l.split('|')[3]) for i, l in enumerate(lines)))

asyncio.run(main())
