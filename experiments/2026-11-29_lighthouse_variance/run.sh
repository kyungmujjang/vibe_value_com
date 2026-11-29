CH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome
for r in 1 2 3; do for s in m.naver.com vibecode.kr quasarzone.com eoltype.vercel.app ridm.ai vuln-04-planner.vercel.app vuln-08-photo-outing.vercel.app; do
 timeout 170 ./node_modules/.bin/lighthouse https://$s/ --chrome-path="$CH" --chrome-flags="--headless=new --no-sandbox --proxy-server=$HTTPS_PROXY --ignore-certificate-errors" --output=json --output-path=out-$s-$r.json --quiet --form-factor=mobile >/dev/null 2>&1; echo "$s $r $?"
done; done
