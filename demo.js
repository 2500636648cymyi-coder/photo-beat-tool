'use strict';
window.demoPhotos = [];
window.bundledSamples = false;
window.sharedBeatTracks = {"sampleSangLien":{"cuts":[0.75,1.74,2.83,3.66,4.77,5.42,6.41,7.36,8.53,9.49,10.36,11.43,12.23,13.19,14.18],"motions":[[{"time":0.75,"progress":0.19,"kind":"mid"},{"time":0.78,"progress":0.34404,"kind":"bass"},{"time":1.09,"progress":0.86391,"kind":"strong-bass"},{"time":1.24,"progress":1,"kind":"bass"}],[{"time":1.74,"progress":0.19,"kind":"mid"},{"time":1.74,"progress":0.81513,"kind":"strong-bass"},{"time":2.2,"progress":1,"kind":"bass"}],[{"time":2.83,"progress":0.19,"kind":"mid"},{"time":2.84,"progress":0.72583,"kind":"strong-bass"},{"time":3.18,"progress":0.86162,"kind":"bass"},{"time":3.34,"progress":1,"kind":"bass"}],[{"time":3.66,"progress":0.19,"kind":"mid"},{"time":3.67,"progress":0.33714,"kind":"bass"},{"time":3.83,"progress":0.47402,"kind":"bass"},{"time":4.33,"progress":1,"kind":"strong-bass"}],[{"time":4.77,"progress":0.19,"kind":"mid"},{"time":4.78,"progress":1,"kind":"strong-bass"}],[{"time":5.42,"progress":0.19,"kind":"mid"},{"time":5.42,"progress":0.34133,"kind":"bass"},{"time":5.95,"progress":0.48118,"kind":"bass"},{"time":6.26,"progress":1,"kind":"strong-bass"}],[{"time":6.41,"progress":0.19,"kind":"mid"},{"time":6.41,"progress":0.36882,"kind":"bass"},{"time":6.91,"progress":1,"kind":"strong-bass"}],[{"time":7.36,"progress":0.19,"kind":"mid"},{"time":7.37,"progress":0.72719,"kind":"strong-bass"},{"time":8.01,"progress":0.86986,"kind":"bass"},{"time":8.35,"progress":1,"kind":"bass"}],[{"time":8.53,"progress":0.19,"kind":"mid"},{"time":8.53,"progress":0.32691,"kind":"bass"},{"time":8.84,"progress":0.85753,"kind":"strong-bass"},{"time":9.01,"progress":1,"kind":"bass"}],[{"time":9.49,"progress":0.19,"kind":"mid"},{"time":9.51,"progress":0.83015,"kind":"strong-bass"},{"time":9.97,"progress":1,"kind":"bass"}],[{"time":10.36,"progress":0.19,"kind":"mid"},{"time":10.6,"progress":0.72565,"kind":"strong-bass"},{"time":10.95,"progress":0.85488,"kind":"bass"},{"time":11.13,"progress":1,"kind":"bass"}],[{"time":11.43,"progress":0.19,"kind":"mid"},{"time":11.44,"progress":0.71073,"kind":"strong-bass"},{"time":11.6,"progress":0.84089,"kind":"bass"},{"time":12.09,"progress":1,"kind":"bass"}],[{"time":12.23,"progress":0.19,"kind":"mid"},{"time":12.39,"progress":0.34686,"kind":"bass"},{"time":12.55,"progress":1,"kind":"strong-bass"}],[{"time":13.19,"progress":0.19,"kind":"mid"},{"time":13.19,"progress":0.34567,"kind":"bass"},{"time":13.72,"progress":0.48788,"kind":"bass"},{"time":14.02,"progress":1,"kind":"strong-bass"}],[{"time":14.18,"progress":0.19,"kind":"mid"},{"time":14.18,"progress":0.33595,"kind":"bass"},{"time":14.68,"progress":0.87374,"kind":"strong-bass"},{"time":14.81,"progress":1,"kind":"bass"}]],"start":0,"tail":0.72,"loop":15},"sampleUnderground":{"cuts":[0.65,1.68,2.69,3.66,4.67,5.46,6.67,7.47,8.45,9.5,10.28,11.3,12.32,13.29,14.3],"motions":[[{"time":0.65,"progress":0.19,"kind":"mid"},{"time":1.06,"progress":1,"kind":"strong-bass"}],[{"time":1.68,"progress":0.19,"kind":"mid"},{"time":2.26,"progress":1,"kind":"strong-bass"}],[{"time":2.69,"progress":0.19,"kind":"mid"},{"time":2.93,"progress":1,"kind":"strong-bass"}],[{"time":3.66,"progress":0.19,"kind":"mid"},{"time":4.27,"progress":1,"kind":"strong-bass"}],[{"time":4.67,"progress":0.19,"kind":"mid"},{"time":4.89,"progress":1,"kind":"strong-bass"}],[{"time":5.46,"progress":0.19,"kind":"mid"},{"time":6.15,"progress":1,"kind":"strong-bass"}],[{"time":6.67,"progress":0.19,"kind":"mid"},{"time":6.87,"progress":1,"kind":"strong-bass"}],[{"time":7.47,"progress":0.19,"kind":"mid"},{"time":8.1,"progress":1,"kind":"strong-bass"}],[{"time":8.45,"progress":0.19,"kind":"mid"},{"time":8.68,"progress":1,"kind":"strong-bass"}],[{"time":9.5,"progress":0.19,"kind":"mid"},{"time":10.08,"progress":1,"kind":"strong-bass"}],[{"time":10.28,"progress":0.19,"kind":"mid"},{"time":10.69,"progress":1,"kind":"strong-bass"}],[{"time":11.3,"progress":0.19,"kind":"mid"},{"time":11.89,"progress":1,"kind":"strong-bass"}],[{"time":12.32,"progress":0.19,"kind":"mid"},{"time":12.57,"progress":1,"kind":"strong-bass"}],[{"time":13.29,"progress":0.19,"kind":"mid"},{"time":13.51,"progress":1,"kind":"strong-bass"}],[{"time":14.3,"progress":0.19,"kind":"mid"},{"time":14.88,"progress":1,"kind":"strong-bass"}]],"start":0,"tail":0.72,"loop":15},"sampleSelector":{"cuts":[0.95,1.9,2.76,3.63,4.58,5.53,6.32,7.34,8.53,9.31,10.27,11.29,12.16,13.1,14.06],"motions":[[{"time":0.95,"progress":0.19,"kind":"mid"},{"time":0.95,"progress":1,"kind":"strong-bass"}],[{"time":1.9,"progress":0.19,"kind":"mid"},{"time":2.53,"progress":0.83487,"kind":"strong-bass"},{"time":2.66,"progress":1,"kind":"bass"}],[{"time":2.76,"progress":0.19,"kind":"mid"},{"time":2.88,"progress":1,"kind":"strong-bass"}],[{"time":3.63,"progress":0.19,"kind":"mid"},{"time":3.63,"progress":0.32546,"kind":"bass"},{"time":3.82,"progress":0.45786,"kind":"bass"},{"time":3.97,"progress":1,"kind":"strong-bass"}],[{"time":4.58,"progress":0.19,"kind":"mid"}],[{"time":5.53,"progress":0.19,"kind":"mid"},{"time":5.54,"progress":0.8321,"kind":"strong-bass"},{"time":6.01,"progress":1,"kind":"bass"}],[{"time":6.32,"progress":0.19,"kind":"mid"},{"time":6.32,"progress":1,"kind":"strong-bass"}],[{"time":7.34,"progress":0.19,"kind":"mid"},{"time":7.59,"progress":1,"kind":"strong-bass"}],[{"time":8.53,"progress":0.19,"kind":"mid"},{"time":8.79,"progress":0.84184,"kind":"strong-bass"},{"time":8.91,"progress":1,"kind":"bass"}],[{"time":9.31,"progress":0.19,"kind":"mid"},{"time":9.8,"progress":0.33127,"kind":"bass"},{"time":9.96,"progress":0.85395,"kind":"strong-bass"},{"time":10.11,"progress":1,"kind":"bass"}],[{"time":10.27,"progress":0.19,"kind":"mid"},{"time":10.27,"progress":0.33204,"kind":"bass"},{"time":10.75,"progress":0.46099,"kind":"bass"},{"time":10.9,"progress":1,"kind":"strong-bass"}],[{"time":11.29,"progress":0.19,"kind":"mid"},{"time":11.4,"progress":0.72385,"kind":"strong-bass"},{"time":11.56,"progress":0.86259,"kind":"bass"},{"time":11.69,"progress":1,"kind":"bass"}],[{"time":12.16,"progress":0.19,"kind":"mid"},{"time":12.17,"progress":0.3284,"kind":"bass"},{"time":12.64,"progress":0.86695,"kind":"strong-bass"},{"time":12.77,"progress":1,"kind":"bass"}],[{"time":13.1,"progress":0.19,"kind":"mid"},{"time":13.5,"progress":0.32471,"kind":"bass"},{"time":13.74,"progress":0.86699,"kind":"strong-bass"},{"time":13.93,"progress":1,"kind":"bass"}],[{"time":14.06,"progress":0.19,"kind":"mid"},{"time":14.08,"progress":1,"kind":"strong-bass"}]],"start":0,"tail":0.72,"loop":15}};
window.publicPreviewTracks = {
  "sampleNightTram": {
    "title": "夜班电车 · Trip-hop",
    "file": "night-tram.m4a",
    "targets": [
      0.5,
      1.5,
      2.5,
      3.5,
      4.5,
      5.5,
      6.5,
      7.5,
      8.5,
      9.5,
      10.5,
      11.5,
      12.5,
      13.5,
      14.5
    ]
  },
  "sampleBlueHour": {
    "title": "蓝调时分 · Jazz",
    "file": "blue-hour.m4a",
    "targets": [
      0.5,
      1.5,
      2.5,
      3.5,
      4.5,
      5.5,
      6.5,
      7.5,
      8.5,
      9.5,
      10.5,
      11.5,
      12.5,
      13.5,
      14.5
    ]
  },
  "sampleSignalStep": {
    "title": "信号律动 · Breakbeat",
    "file": "signal-step.m4a",
    "targets": [
      0.5,
      1.5,
      2.5,
      3.5,
      4.5,
      5.5,
      6.5,
      7.5,
      8.5,
      9.5,
      10.5,
      11.5,
      12.5,
      13.5,
      14.5
    ]
  }
};
