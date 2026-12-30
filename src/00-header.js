// ==UserScript==
// @name         Rewards Automator
// @namespace    https://github.com/ezurinho/rewards-automator
// @version      3.52.0
// @description  Full-auto, invisible Microsoft Rewards automator: starts by itself on every Bing and Rewards tab (no Start button), zero visible tabs or windows (hidden same-origin search frame), silent Daily set, More activities, punch card steps and claims, Explore on Bing cards with the right search term, Visual Search, Bing sign-in check, fresh Bing suggestions, streak watch, points left today, real task detection (Today's points, streak, every goal card), auto that keeps going while work is left, points worth in dollars, last run summary, working RGB accent, verified updates, live totals, goal watch, clean panel with a progress ring, and a floating Rewards chip on every page.
// @author       ezurinho
// @match        https://www.bing.com/*
// @match        https://*.bing.com/*
// @match        https://rewards.bing.com/*
// @match        https://rewards.microsoft.com/*
// @updateURL    https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js
// @downloadURL  https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js
// @supportURL   https://github.com/ezurinho/rewards-automator/issues
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        GM_notification
// @grant        GM_openInTab
// @connect      login.live.com
// @connect      prod.rewardsplatform.microsoft.com
// @connect      api.bing.com
// @connect      www.bing.com
// @connect      rewards.microsoft.com
// @connect      rewards.bing.com
// @connect      api.github.com
// @connect      github.com
// @connect      raw.githubusercontent.com
// @connect      objects.githubusercontent.com
// @connect      release-assets.githubusercontent.com
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
    'use strict';

