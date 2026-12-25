async def run_gps_simulator_tick(
    session: AsyncSession,
    *,
    moved_ambulances: set[UUID] | None = None,
) -> list[dict[str, Any]]:
