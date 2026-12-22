/* Visual masking only. Never remove inert, enable disabled options or modify app state. */
(() => {
  const quietAttribute = 'data-model-switcher-quiet';
  const frozenAttribute = 'data-model-switcher-frozen';
  const widthProperty = '--model-switcher-frozen-width';
  function start(getButton) {
    const root = document.documentElement;
    const initial = getButton();
    let preview, wrapper, frame, ended = false;
    function unfreeze() {
      if (!wrapper) return;
      wrapper.removeAttribute(frozenAttribute);
      wrapper.style.removeProperty(widthProperty);
      wrapper = null;
    }
    function stop() {
      if (ended) return;
      ended = true;
      if (frame !== undefined) cancelAnimationFrame(frame);
      root.removeAttribute(quietAttribute);
      unfreeze();
      preview?.remove();
    }
    try {
      if (initial) {
        const rect = initial.getBoundingClientRect();
        // Keep a purely visual snapshot of the existing button, outside the
        // real picker. No React handlers are copied and it cannot receive input.
        preview = initial.cloneNode(true);
        for (const node of [preview, ...preview.querySelectorAll('*')]) {
          for (const attribute of [...node.attributes]) {
            if (attribute.name === 'id' || attribute.name.startsWith('aria-') ||
                attribute.name.startsWith('data-') || attribute.name.startsWith('on') ||
                attribute.name === 'name' || attribute.name === 'tabindex') {
              node.removeAttribute(attribute.name);
            }
          }
        }
        preview.setAttribute('data-model-switcher-preview','');
        preview.setAttribute('aria-hidden','true');
        preview.setAttribute('inert','');
        preview.tabIndex = -1;
        const style = getComputedStyle(initial);
        Object.assign(preview.style, {
          position:'fixed', zIndex:'2147483646', margin:'0', pointerEvents:'none',
          left:rect.left+'px', top:rect.top+'px', width:rect.width+'px', height:rect.height+'px',
          minWidth:rect.width+'px', maxWidth:rect.width+'px', boxSizing:'border-box',
          font:style.font, color:style.color, background:style.background,
          border:style.border, borderRadius:style.borderRadius, outline:'none',
          boxShadow:'none', opacity:'1', transition:'none'
        });
        document.body.append(preview);
        const initialWrapper = initial.closest('[data-composer-model-picker]');
        const fixedWidth = initialWrapper?.getBoundingClientRect().width;
        function position() {
          if (ended) return;
          const button = getButton();
          const current = button?.closest('[data-composer-model-picker]');
          if (current !== wrapper) {
            unfreeze();
            if (current && fixedWidth > 0) {
              wrapper = current;
              wrapper.style.setProperty(widthProperty,fixedWidth+'px');
              wrapper.setAttribute(frozenAttribute,'');
            }
          }
          if (button && wrapper) {
            const r = button.getBoundingClientRect();
            preview.style.left = r.left+'px';
            preview.style.top = r.top+'px';
            preview.style.display = '';
          } else {
            preview.style.display = 'none';
          }
          frame = requestAnimationFrame(position);
        }
        position();
      }
      root.setAttribute(quietAttribute,'');
    } catch (error) {
      // If the snapshot cannot be made, continue with ordinary visible UI.
      stop();
      console.warn('Model Switcher visual masking unavailable',error);
    }
    return {stop};
  }
  globalThis.ModelSwitcherPresentation={start};
})();
