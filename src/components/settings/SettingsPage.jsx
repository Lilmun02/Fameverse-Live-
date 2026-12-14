export default function SettingsPage({title,onBack,children,className='',action=null}){
  return <section className={`fv-settings-page ${className}`} aria-label={title}>
    <header className="fv-settings-page-bar">
      <button type="button" className="fv-settings-page-back" onClick={onBack} aria-label="← Settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
      <h2>{title}</h2>
      {action||<span/>}
    </header>
    {children}
  </section>
}
