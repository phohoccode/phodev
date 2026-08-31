import { useEffect, useState } from "react";

export function ProfileAvatar({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(!src);
  useEffect(() => setFailed(!src), [src]);
  return <div className="profile-avatar">{!failed ? <img src={src ?? undefined} alt={name} onError={() => setFailed(true)} /> : name.charAt(0).toUpperCase()}</div>;
}
