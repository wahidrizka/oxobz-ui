'use client';

import {
    createContext,
    forwardRef,
    useCallback,
    useContext,
    useState,
    type AnchorHTMLAttributes,
    type ComponentType,
    type HTMLAttributes,
    type ReactNode,
} from 'react';
import {
    File as FileIcon,
    FolderClosed,
    FolderOpen,
    FunctionEdgeColor,
    FunctionMiddleware,
    FunctionSquare,
    type IconProps,
} from '@oxobz/icons';
import { cn } from '../../utils/cn';
import styles from './FileTree.module.css';

/* ------------------------------------------------------------------ */
/*  Depth context — drives the `data-tree-indent` guide spans          */
/* ------------------------------------------------------------------ */

/**
 * Nesting depth of the current row. The root `Tree` provides 0; each
 * `Folder` increments it by 1 for its own children so nested rows render
 * one `data-tree-indent` guide span per ancestor level (file-tree.html:
 * `.vc-config.json` sits 4 folders deep and renders 4 indent spans).
 */
const TreeDepthContext = createContext<number>(0);

/** Renders `depth` indent-guide spans (`data-tree-indent`, styled in FileTree.module.css). */
function IndentGuides({ depth }: { depth: number }): ReactNode {
    if (depth <= 0) return null;
    return Array.from({ length: depth }, (_, i) => (
        // eslint-disable-next-line react/no-array-index-key -- depth is stable per row
        <span key={i} className={styles.indent} data-tree-indent="" />
    ));
}

/* ------------------------------------------------------------------ */
/*  Tree (root)                                                        */
/* ------------------------------------------------------------------ */

export interface TreeProps extends HTMLAttributes<HTMLDivElement> {
    children?: ReactNode;
    /** Puts the tree on a card and sets its text at 16px instead of 13px. */
    card?: boolean;
}

/**
 * Tree — the root container of a file tree. Directly nests `Folder` and
 * `File` rows (file-tree.html Show-code: `<Tree><Folder>…</Folder></Tree>`).
 *
 * Measured off the live page on 12 Sep 2026: no element in the tree carries
 * a component marker, data-version, data-state, data-type or aria-expanded.
 * An older build here had all five; they are gone.
 */
const Tree = forwardRef<HTMLDivElement, TreeProps>(
    ({ className, children, card = false, ...rest }, ref) => (
        <div
            {...rest}
            ref={ref}
            className={cn(styles.tree, card && styles.card, className)}
        >
            <TreeDepthContext.Provider value={0}>
                {children}
            </TreeDepthContext.Provider>
        </div>
    ),
);
Tree.displayName = 'Tree';

/* ------------------------------------------------------------------ */
/*  Folder                                                             */
/* ------------------------------------------------------------------ */

export interface FolderProps
    extends Omit<HTMLAttributes<HTMLLIElement>, 'children' | 'onToggle'> {
    /** Folder name, rendered as the row label and the `title` attribute. */
    name: string;
    /** Shown in both places instead of `name`. */
    label?: string;
    /** Uncontrolled initial expanded state. Default `false`. */
    defaultOpen?: boolean;
    /** Controlled expanded state. When provided, the Folder is fully controlled. */
    open?: boolean;
    /** Called with the new state whenever the row is clicked. */
    onToggle?: (open: boolean) => void;
    /** Class for the label, as in production, not for the row. */
    className?: string;
    /** Nested `Folder` / `File` rows. */
    children?: ReactNode;
}

/**
 * Folder — an expandable directory row. Clicking the row toggles its
 * children; the folder icon swaps between `FolderClosed` and `FolderOpen`
 * to mirror the two distinct icon paths captured in file-tree.html (the
 * `app` folder, collapsed, uses the closed-folder path; every `defaultOpen`
 * folder above it uses the open-folder path).
 *
 * Supports both uncontrolled (`defaultOpen`) and controlled (`open` +
 * `onToggle`) usage.
 */
const Folder = forwardRef<HTMLLIElement, FolderProps>(
    (
        {
            name,
            label = name,
            defaultOpen = false,
            open,
            onToggle,
            className,
            children,
            ...rest
        },
        ref,
    ) => {
        const depth = useContext(TreeDepthContext);
        const [internalOpen, setInternalOpen] = useState(defaultOpen);
        const isOpen = open ?? internalOpen;

        const handleToggle = useCallback(() => {
            onToggle?.(!isOpen);
            if (open === undefined) setInternalOpen(!isOpen);
        }, [isOpen, open, onToggle]);

        return (
            <li
                {...rest}
                ref={ref}
                className={styles.folderItem}
                title={label}
            >
                {/* Production writes the full-bleed width inline, not in a class. */}
                <button
                    type="button"
                    aria-expanded={isOpen}
                    className={styles.folderButton}
                    style={{ width: 'calc(100% + 8px)' }}
                    onClick={handleToggle}
                >
                    <IndentGuides depth={depth} />
                    <span className={styles.icon}>
                        {isOpen ? <FolderOpen size={16} /> : <FolderClosed size={16} />}
                    </span>
                    <span className={cn(styles.label, className)}>{label}</span>
                </button>
                {isOpen && (
                    <ul>
                        <TreeDepthContext.Provider value={depth + 1}>
                            {children}
                        </TreeDepthContext.Provider>
                    </ul>
                )}
            </li>
        );
    },
);
Folder.displayName = 'Folder';

/* ------------------------------------------------------------------ */
/*  File                                                               */
/* ------------------------------------------------------------------ */

/**
 * Function runtime that a file deploys as. Each has an icon of its own.
 *
 * Verified path-for-path against file-tree-expanded.html — the `app` folder was captured actually
 * open this time — via its Show-code JSX:
 * `<File name="main.tsx" type="edge-function" />`,
 * `<File name="dashboard.tsx" type="lambda" />`,
 * `<File name="dashboard.tsx" type="middleware" />` (lines 19-21), matched
 * 1:1 in that order against the three rendered rows under `app`. Each swaps
 * the row's icon to a distinct `@oxobz/icons` component — see
 * FILE_TYPE_ICONS below for the per-type mapping and match evidence.
 */
export type FileType = 'file' | 'edge-function' | 'lambda' | 'middleware';

export interface FileProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> {
    /** File name, rendered as the row label and the `title` attribute. */
    name: string;
    /** Shown in both places instead of `name`. */
    label?: string;
    /** Marks the file at hand: bolder text and a darker icon. */
    active?: boolean;
    /** `false` leaves the icon out. Default `true`. */
    showIcon?: boolean;
    /** Optional link target. When omitted, the row renders as a plain (non-navigating) row. */
    href?: string;
    /** Function runtime this file deploys as, which swaps the row's icon. Default `file`. See FILE_TYPE_ICONS. */
    type?: FileType;
}

/**
 * `type` -> icon, verified path-for-path against file-tree-expanded.html
 * (arc-vs-cubic-bezier notation, 2-decimal rounding, collinear-point
 * removal, and path start-point rotation only — same shapes/colors; all
 * expected artifacts of the production build's SVGO pass over the same
 * source icon, the same kind of diff already seen confirming `main.tsx`):
 *  - "edge-function" -> FunctionEdgeColor. Two-tone: base glyph path in
 *    currentColor, accent path in var(--ds-purple-700) — matches
 *    `main.tsx`'s two <path> elements exactly, accent color included.
 *  - "lambda"        -> FunctionSquare. Single-color (currentColor only)
 *    rounded-square frame + brace glyph — matches the first
 *    `dashboard.tsx` row.
 *  - "middleware"    -> FunctionMiddleware. Same rounded-square frame as
 *    FunctionSquare, "m"-shaped glyph, wrapped in a <clipPath> — matches
 *    the second `dashboard.tsx` row.
 *
 * `Lambda` / `LambdaRectangle` / `LambdaRectangleFill` (a literal Greek
 * lambda glyph) and `Middleware` (a circular sync-arrows glyph) were the
 * naively name-matched candidates but do NOT match either rendered icon —
 * ruled out by comparing `d=` path data coordinate-by-coordinate, not by
 * name association.
 */
const FILE_TYPE_ICONS: Partial<Record<FileType, ComponentType<IconProps>>> = {
    'edge-function': FunctionEdgeColor,
    lambda: FunctionSquare,
    middleware: FunctionMiddleware,
};

/**
 * File — a leaf row. Renders an `<a>` (matching file-tree.html exactly,
 * including the no-`href` case for `index.js`, where the anchor has no
 * `href` attribute at all rather than falling back to a `<span>`/`<button>`).
 *
 * `IndentGuides` render as a sibling *before* the `<a>` (both children of the
 * `<li>`), not nested inside it — confirmed from file-tree-open.html's
 * `.vc-config.json` / `index.js` rows, where the 4 `data-tree-indent` spans
 * sit directly under `<li>` ahead of the anchor. This differs from `Folder`,
 * whose indent spans *are* nested inside its `<button>` — an asymmetry the
 * production markup itself exhibits, not a copy-paste error here. Getting
 * this right matters visually: because `.fileLink` carries the full-bleed
 * hover background (`margin-left:-8px` + `width:calc(100% + 8px)`), nesting
 * the guides inside it (as a prior revision did) would extend the hover
 * highlight underneath the indent lines; keeping them as flex siblings lets
 * the anchor shrink to start right after the last guide, so hovering a
 * nested file only highlights from its icon onward, matching production.
 *
 * The icon swaps per `type` via FILE_TYPE_ICONS, falling back to the
 * generic `FileIcon`. Both cases share the same wrapper span/classes
 * (`.icon.fileIcon`); only the inner `<svg>` differs.
 */
const File = forwardRef<HTMLAnchorElement, FileProps>(
    (
        { name, label = name, active, type = 'file', showIcon = true, className, style, ...rest },
        ref,
    ) => {
        const depth = useContext(TreeDepthContext);
        const TypeIcon = FILE_TYPE_ICONS[type] ?? FileIcon;

        return (
            <li className={styles.item} title={label}>
                <IndentGuides depth={depth} />
                <a
                    {...rest}
                    ref={ref}
                    className={cn(styles.fileLink, active && styles.active, className)}
                    style={{ width: 'calc(100% + 8px)', ...style }}
                >
                    {showIcon && (
                        <span className={cn(styles.icon, styles.fileIcon)}>
                            <TypeIcon size={14} />
                        </span>
                    )}
                    <span className={styles.label}>{label}</span>
                </a>
            </li>
        );
    },
);
File.displayName = 'File';

export { Tree, Folder, File };
