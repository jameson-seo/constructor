#!/bin/bash
cd "$(dirname "$0")"
[ -x build/server/uw-constructor-server ] || bash server/build.sh
exec build/server/uw-constructor-server --web web --open
