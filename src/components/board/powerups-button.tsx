"use client";

// Power-Ups button in the board bar, next to the bell (2026-12-23), and the
// popup it opens.
import { IconPlug } from "@/components/icons";
import { IconButton } from "@/components/ui/core/icon-button";
import { Popover } from "@/components/ui/core/popover";
import { PowerupsPanel } from "./powerups-panel";
import { useMessage } from "./use-message";

export function PowerupsButton({ boardId, code, canManage }: { boardId: string; code: string; canManage: boolean }) {
  const [say, message] = useMessage();
  return (
    <>
      <Popover title="Power-Ups" size="lg" align="end" className="bd-tall" trigger={<IconButton size="md" label="Power-Ups" icon={<IconPlug size={18} />} />}>
        <PowerupsPanel boardId={boardId} code={code} canManage={canManage} onMsg={say} />
      </Popover>
      {message}
    </>
  );
}
