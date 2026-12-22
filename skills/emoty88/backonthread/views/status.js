(()=>{
  const panel = document.getElementById('collab-status').querySelector('footer details')
  if (!panel) return
  const restore = state => { panel.open = state?.privateContent?.expanded === true }
  restore(window.openai?.widgetState)
  panel.querySelector('summary').addEventListener('click', () => {
    requestAnimationFrame(() => {
      window.openai?.setWidgetState?.({modelContent:null, privateContent:{expanded:panel.open}})?.catch(()=>{})
    })
  })
  window.addEventListener('openai:set_globals', event => {
    const state = event.detail?.globals?.widgetState
    if (state) restore(state)
  })
})()
