#!/bin/bash
cd "$(dirname "$0")"
[ -x build/server/constructorr-server ] || bash server/build.sh
exec build/server/constructorr-server --web web --open
