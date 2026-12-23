import type { FileSystemTree, WebContainer } from '@webcontainer/api';
import { FileItem } from '../types';
import { flattenFiles } from './fileTree';

function toFileSystemTree(items: FileItem[]): FileSystemTree {
    const tree: FileSystemTree = {};
    for (const item of items) {
        tree[item.name] =
            item.type === 'folder'
                ? { directory: toFileSystemTree(item.children ?? []) }
                : { file: { contents: item.content ?? '' } };
    }
    return tree;
}

function parentDir(path: string) {
    return path.slice(0, path.lastIndexOf('/'));
}

/**
 * Writes the in-memory file tree into the WebContainer.
 * The first sync mounts the whole tree in one call; later syncs write only files whose
 * content changed (in parallel), so unchanged files don't trigger Vite HMR reloads.
 *
 * `written` (path → content) and `createdDirs` track what is already on disk and are
 * updated in place.
 */
export async function syncFilesToContainer(
    webcontainer: WebContainer,
    files: FileItem[],
    written: Map<string, string>,
    createdDirs: Set<string>
) {
    const allFiles = flattenFiles(files);

    if (written.size === 0) {
        await webcontainer.mount(toFileSystemTree(files));
        for (const [path, content] of allFiles) {
            written.set(path, content);
            for (let dir = parentDir(path); dir; dir = parentDir(dir)) createdDirs.add(dir);
        }
        return;
    }

    const changed = allFiles.filter(([path, content]) => written.get(path) !== content);
    if (changed.length === 0) return;

    const missingDirs = new Set(
        changed.map(([path]) => parentDir(path)).filter((dir) => dir && !createdDirs.has(dir))
    );
    await Promise.all([...missingDirs].map((dir) => webcontainer.fs.mkdir(dir, { recursive: true })));
    missingDirs.forEach((dir) => createdDirs.add(dir));

    await Promise.all(
        changed.map(async ([path, content]) => {
            await webcontainer.fs.writeFile(path, content);
            written.set(path, content);
        })
    );
}
