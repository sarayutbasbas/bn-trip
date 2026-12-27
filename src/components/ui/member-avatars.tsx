import { AnimalAvatar } from "./animal-avatar";

import { tripAvatarOrder } from "@/src/lib/trip-avatar-order";

type AvatarMember = {
  id: string;
  role: string;
  display_name?: string | null;
  email?: string | null;
  avatar_url?: string | null;
};

export function MemberAvatars({
  members,
  limit = 3,
}: {
  members: AvatarMember[];
  limit?: number;
}) {
  const { visible, hidden } = tripAvatarOrder(members, limit);
  const avatar = (member: AvatarMember) => {
    const label = (member.display_name || member.email || "?").trim();
    return (
      <span
        key={member.id}
        data-person-kind={
          member.role === "owner"
            ? "owner"
            : member.id.startsWith("guest:")
              ? "guest"
              : "email"
        }
        className={`shared-trip-avatar ${member.role === "owner" ? "shared-trip-avatar-owner" : "shared-trip-avatar-collaborator"}`}
        title={label}
        style={
          member.avatar_url
            ? { backgroundImage: `url("${member.avatar_url}")` }
            : undefined
        }
      >
        {!member.avatar_url && <AnimalAvatar id={member.id} />}
      </span>
    );
  };
  return (
    <>
      {hidden > 0 && (
        <span className="shared-trip-avatar shared-trip-more">+{hidden}</span>
      )}
      {visible.map(avatar)}
    </>
  );
}
