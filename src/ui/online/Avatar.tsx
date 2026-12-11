import { parseAvatar } from '../../online/profile';
import { IconDefs } from '../PieceSvg';

/** Default avatar: a white piece symbol on a coloured rounded tile. */
export function Avatar({ id, size = 48 }: { id?: string; size?: number }) {
  const { piece, color } = parseAvatar(id);
  return (
    <svg className="avatar" viewBox="-0.5 -0.5 1 1" width={size} height={size} aria-hidden="true">
      <IconDefs set="vn" />
      <rect x={-0.5} y={-0.5} width={1} height={1} rx={0.22} fill={color} />
      <rect x={-0.4} y={-0.4} width={0.8} height={0.8} fill="#fff" mask={`url(#ico-vn-${piece})`} transform="scale(1.1)" />
    </svg>
  );
}
