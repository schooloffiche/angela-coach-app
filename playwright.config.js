'use strict';
const {defineConfig}=require('./functions/node_modules/@playwright/test');
module.exports=defineConfig({testDir:'./tests/e2e',timeout:45000,expect:{timeout:15000},fullyParallel:false,workers:1,retries:0,use:{baseURL:'http://127.0.0.1:5000',headless:true,trace:'retain-on-failure'},reporter:[['line'],['html',{outputFolder:'test-results/playwright-report',open:'never'}]],outputDir:'test-results/playwright'});
