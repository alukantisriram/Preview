interface TabViewProps {
  activeTab: 'code' | 'preview';
  onTabChange: (tab: 'code' | 'preview') => void;
}

const TABS = [
  { id: 'code' as const, label: 'Code' },
  { id: 'preview' as const, label: 'Preview' },
];

export function TabView({ activeTab, onTabChange }: TabViewProps) {
  return (
    <div className="flex items-stretch" role="tablist">
      {TABS.map((tab, i) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onTabChange(tab.id)}
            className={`relative px-6 flex items-center gap-2.5 label-mono border-r border-white/[0.08] transition-colors duration-200 ${
              isActive ? 'text-white' : 'text-white/45 hover:text-white/80'
            }`}
          >
            <span>{String(i + 1).padStart(2, '0')}</span>
            <span>{tab.label}</span>
            {isActive && <span className="absolute left-0 right-0 -bottom-px h-px bg-white" />}
          </button>
        );
      })}
    </div>
  );
}
