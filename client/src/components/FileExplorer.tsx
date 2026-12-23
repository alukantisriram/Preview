import { memo, useState } from 'react';
import { Folder, FolderOpen, FileText, ChevronRight } from 'lucide-react';
import { FileItem } from '../types';

interface FileExplorerProps {
  files: FileItem[];
  selectedPath?: string;
  onFileSelect: (file: FileItem) => void;
}

interface FileNodeProps {
  item: FileItem;
  depth: number;
  selectedPath?: string;
  onFileClick: (file: FileItem) => void;
}

function countFiles(items: FileItem[]): number {
  return items.reduce((n, item) => n + (item.type === 'folder' ? countFiles(item.children ?? []) : 1), 0);
}

// Memoized: buildFileTree keeps unchanged subtrees referentially equal, so only the
// branch containing a new or updated file re-renders.
const FileNode = memo(function FileNode({ item, depth, selectedPath, onFileClick }: FileNodeProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isSelected = item.type === 'file' && item.path === selectedPath;

  const handleClick = () => {
    if (item.type === 'folder') {
      setIsExpanded(!isExpanded);
    } else {
      onFileClick(item);
    }
  };

  return (
    <div className="select-none">
      <button
        type="button"
        className={`relative w-full h-[30px] flex items-center gap-2 pr-3 text-left font-mono text-xs transition-colors duration-100 ${
          isSelected ? 'bg-[#111] text-white' : 'text-white/65 hover:bg-[var(--bg-hover)] hover:text-white'
        }`}
        style={{ paddingLeft: 16 + depth * 16 }}
        onClick={handleClick}
      >
        {isSelected && <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-white" />}
        {item.type === 'folder' ? (
          <>
            <ChevronRight
              className="w-3 h-3 flex-shrink-0 text-white/45 transition-transform duration-150"
              style={{ transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}
            />
            {isExpanded ? (
              <FolderOpen className="w-3.5 h-3.5 flex-shrink-0 text-white/70" strokeWidth={1.5} />
            ) : (
              <Folder className="w-3.5 h-3.5 flex-shrink-0 text-white/70" strokeWidth={1.5} />
            )}
          </>
        ) : (
          <>
            <span className="w-3 flex-shrink-0" />
            <FileText
              className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-white' : 'text-white/40'}`}
              strokeWidth={1.5}
            />
          </>
        )}
        <span className="truncate">{item.name}</span>
      </button>

      {item.type === 'folder' && isExpanded && item.children && (
        <div>
          {item.children.map((child) => (
            <FileNode
              key={child.path}
              item={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onFileClick={onFileClick}
            />
          ))}
        </div>
      )}
    </div>
  );
});

export const FileExplorer = memo(function FileExplorer({ files, selectedPath, onFileSelect }: FileExplorerProps) {
  const total = countFiles(files);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="h-12 flex-shrink-0 px-5 flex items-center justify-between border-b border-white/[0.08]">
        <span className="label-mono text-white/45">03 / Files</span>
        {total > 0 && <span className="label-mono text-white/45">{String(total).padStart(2, '0')}</span>}
      </div>
      <div className="flex-1 overflow-auto custom-scrollbar py-2.5">
        {files.map((file) => (
          <FileNode
            key={file.path}
            item={file}
            depth={0}
            selectedPath={selectedPath}
            onFileClick={onFileSelect}
          />
        ))}
      </div>
    </div>
  );
});
