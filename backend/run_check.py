import asyncio
import asyncpg

async def main():
    conn = await asyncpg.connect('postgresql://lifelink:lifelink@localhost:5432/lifelink_test')
    rows = await conn.fetch("SELECT column_name, ordinal_position FROM information_schema.columns WHERE table_name = 'hospital_beds' ORDER BY ordinal_position")
    for row in rows:
        print(row['ordinal_position'], row['column_name'])
    await conn.close()

asyncio.run(main())
