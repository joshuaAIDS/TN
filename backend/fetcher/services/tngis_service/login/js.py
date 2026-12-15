_LOGGED_IN_JS = r"""() => {
  const vis = e => e && e.offsetParent !== null;
  const cap = [...document.querySelectorAll('input')].some(i => /captcha/i.test(i.placeholder || '') && vis(i));
  const pass = [...document.querySelectorAll('input[type=password]')].some(vis);
  const text = document.body.innerText || '';
  const out = /log\s*out|sign\s*out|my\s*profile|welcome/i.test(text);
  return {cap, pass, out};
}"""
