"use client";

import dynamic from "next/dynamic";

const PuneRequestMap = dynamic(() => import("./PuneRequestMap"), { ssr: false });

export default PuneRequestMap;
export { PuneRequestMap };
