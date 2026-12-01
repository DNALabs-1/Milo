import { Orb } from "./Orb";

type Props = { className?: string };

/** The Milo marks, all built from the orb. */
export const MarkOrange = ({ className }: Props) => <Orb className={className} variant="full" />;
export const MarkWhite = ({ className }: Props) => <Orb className={className} variant="simple" />;
export const MarkGlyph = ({ className }: Props) => <Orb className={className} variant="mono" />;
