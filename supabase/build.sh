#!/bin/sh
# Makes the one file you paste into Supabase: the server code plus Ember's own rules,
# so the streak and the weekly review are worked out the same way in both places.
cd "$(dirname "$0")" && mkdir -p functions/ember
{ echo '// @ts-nocheck'
  echo '// Paste this whole file into the "ember" Edge Function, deploy, and keep "Verify JWT" OFF: it does its own checks.'
  echo '// Made by supabase/build.sh. Edit supabase/src/ember.ts and the rule files instead.'
  cat src/ember.ts ../streak.js ../gym.js ../logs.js | grep -v '^if (typeof module'
} > functions/ember/index.ts
