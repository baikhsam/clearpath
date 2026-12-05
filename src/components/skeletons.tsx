/** Placeholders shaped like each page, shown while its data loads, so nothing jumps when it arrives. */

function Bar({ w, h = 12, className = "" }: { w: number | string; h?: number; className?: string }) {
  return <span className={`sk ${className}`} style={{ width: w, height: h }} />;
}

function Loading({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="sk-wrap" aria-busy="true">
      <span className="sr-only" role="status">{label}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

function Rows({ n, cols }: { n: number; cols?: string }) {
  return (
    <div className="panel qtable">
      {Array.from({ length: n }, (_, i) => (
        <div className="tr" key={i} style={cols ? { gridTemplateColumns: cols } : undefined}>
          <div className="c1 sk-col"><Bar w="70%" h={14} /><Bar w="45%" /></div>
          <div className="c4"><Bar w="60%" h={14} /></div>
          {!cols && <div className="c2"><Bar w="55%" /></div>}
          <div className="c5" style={{ display: "flex", justifyContent: "flex-end" }}><Bar w={40} /></div>
        </div>
      ))}
    </div>
  );
}

export function QueueSkeleton() {
  return (
    <Loading label="Loading the queue…">
      <div className="qtools"><Bar w={360} h={34} className="sk-seg" /></div>
      <Rows n={4} />
    </Loading>
  );
}

function Head({ actions = false }: { actions?: boolean }) {
  return (
    <div className="head">
      <div className="sk-col" style={{ flex: 1 }}><Bar w="min(420px, 80%)" h={32} /><Bar w="min(560px, 90%)" /></div>
      {actions && <div className="sk-row"><Bar w={96} h={40} /><Bar w={180} h={40} /></div>}
    </div>
  );
}

function AdPanel() {
  return (
    <section className="panel">
      <div className="panel-h"><Bar w={220} /><Bar w={300} h={34} className="sk-seg" /></div>
      <div className="panel-b">
        <Bar w={200} />
        <div className="sk-ad"><Bar w="85%" h={28} /><Bar w="60%" h={28} /><Bar w="40%" /><Bar w={130} h={42} /></div>
      </div>
    </section>
  );
}

function ListPanel({ items }: { items: number }) {
  return (
    <section className="panel">
      <div className="panel-b">
        <Bar w="80%" h={22} />
        {Array.from({ length: items }, (_, i) => (
          <div className="item" key={i} style={{ marginTop: i ? 0 : 16 }}>
            <span className="sk" style={{ width: 20, height: 20, borderRadius: "50%" }} />
            <div className="sk-col"><Bar w={120} /><Bar w="70%" h={14} /><Bar w="95%" /><Bar w="80%" /></div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ReviewSkeleton() {
  return (
    <Loading label="Loading the ad…">
      <Head actions />
      <div className="grid2"><AdPanel /><ListPanel items={3} /></div>
    </Loading>
  );
}

export function MyAdsSkeleton() {
  return (
    <Loading label="Loading your ads…">
      <div className="qhead"><div className="sk-col"><Bar w={180} h={32} /><Bar w={220} /></div><Bar w={120} h={36} /></div>
      <div style={{ marginTop: 24 }}><Rows n={3} cols="minmax(0,2fr) minmax(0,1.6fr) 120px" /></div>
    </Loading>
  );
}

export function MyAdSkeleton() {
  return (
    <Loading label="Loading the ad…">
      <Bar w={60} />
      <Head />
      <div className="grid2"><AdPanel /><ListPanel items={2} /></div>
    </Loading>
  );
}

export function FormSkeleton() {
  return (
    <Loading label="Loading the form…">
      <Bar w={60} />
      <Head />
      <div className="compose">
        <section className="panel">
          <div className="panel-b sk-col" style={{ gap: 12 }}>
            {[36, 36, 64, 64].map((h, i) => <div key={i} className="sk-col"><Bar w={120} /><Bar w="100%" h={h} /></div>)}
            <Bar w={150} h={40} />
          </div>
        </section>
        <AdPanel />
      </div>
    </Loading>
  );
}

export function ActivitySkeleton() {
  return (
    <Loading label="Loading activity…">
      <div className="panel sk-stats">
        {Array.from({ length: 5 }, (_, i) => <div key={i} className="panel-b sk-col"><Bar w="80%" /><Bar w={60} h={24} /><Bar w="90%" /></div>)}
      </div>
      <section className="panel" style={{ marginTop: 40 }}>
        <div className="panel-b">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="sk-row" style={{ padding: "10px 0" }}><Bar w={110} /><Bar w={`${50 + ((i * 17) % 40)}%`} /></div>)}
        </div>
      </section>
    </Loading>
  );
}
