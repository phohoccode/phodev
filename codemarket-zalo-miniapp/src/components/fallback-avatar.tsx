import { useEffect, useState } from "react";
import { Avatar } from "zmp-ui";

interface FallbackAvatarProps {
  src?: string | null;
  name: string;
  size?: number;
  className?: string;
}

export function FallbackAvatar({
  src,
  name,
  size = 48,
  className = "",
}: FallbackAvatarProps) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  return (
    <Avatar className={className} size={size}>
      {failed || !src ? (
        name.charAt(0).toUpperCase()
      ) : (
        <img
          className="h-full w-full object-cover"
          src={src}
          alt={name}
          onError={() => setFailed(true)}
        />
      )}
    </Avatar>
  );
}
