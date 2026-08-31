import { useEffect, useState } from "react";

export function ProfileAvatar({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(!src);
  useEffect(() => setFailed(!src), [src]);
  return <div className="inline-flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#dbeaff] text-xl font-bold text-brand">{!failed ? <img className="h-full w-full object-cover" src={src ?? undefined} alt={name} onError={() => setFailed(true)} /> : name.charAt(0).toUpperCase()}</div>;
}
