# JARVIS Cartoon Video Maker — Starter Project

यह Android + Claude के लिए शुरुआती प्रोजेक्ट है। यह अभी **पूरा वीडियो जनरेटर नहीं** है।
यह एक MCP सर्वर का ढाँचा देता है जिसे Claude Custom Connector से जोड़ा जा सकता है।
वास्तविक कार्टून/वीडियो/आवाज़ बनाने के लिए किसी वीडियो सेवा की API और उसकी API key जोड़नी होगी।
कई सेवाएँ सीमित मुफ्त क्रेडिट देती हैं; हमेशा मुफ्त और असीमित जनरेशन की गारंटी नहीं है।

## इसमें अभी क्या है?
- Claude के लिए MCP endpoint (`/mcp`)
- `plan_cartoon_video` टूल: कहानी, सीन, डायलॉग और वीडियो-निर्माण निर्देश तैयार करता है
- `check_setup` टूल: बताता है कि वीडियो सेवा की API कॉन्फ़िगर है या नहीं
- वीडियो API जोड़ने के लिए सुरक्षित placeholder

## Android से सेटअप का रास्ता
1. इस ZIP को डाउनलोड करके किसी भरोसेमंद कंप्यूटर/क्लाउड IDE में खोलें। केवल Android फोन से भी GitHub की वेबसाइट इस्तेमाल की जा सकती है, लेकिन पहली बार सेटअप थोड़ा कठिन हो सकता है।
2. GitHub पर नया repository बनाकर इस फ़ोल्डर की फाइलें अपलोड करें।
3. किसी Node.js होस्टिंग सेवा पर deploy करें जो HTTPS और लंबे समय तक चलने वाला web service देती हो।
4. होस्टिंग में environment variable `VIDEO_API_URL` और `VIDEO_API_KEY` तभी भरें जब आपने किसी वीडियो सेवा का API चुना हो। अभी इन्हें खाली छोड़ सकते हैं।
5. deploy होने के बाद आपका MCP URL होगा: `https://आपका-domain/mcp`
6. Claude में Settings/Customize → Connectors → Add custom connector में यह URL जोड़ें। Claude के इंटरफ़ेस में नाम थोड़े अलग हो सकते हैं।
7. ध्यान दें: सर्वर को सार्वजनिक करने से पहले authentication जोड़ना जरूरी है। इस starter में production-grade authentication नहीं है; इसे सार्वजनिक रूप से deploy न करें जब तक सुरक्षा न जोड़ी जाए।

## जरूरी सीमाएँ
- Claude खुद Android पर किसी ऐप को चुपचाप इंस्टॉल नहीं कर सकता।
- यह starter अपने आप कोई वीडियो नहीं बनाता; यह योजना और integration का आधार है।
- वास्तविक generation के लिए चुने हुए provider की API, billing/credits, और API integration आवश्यक हैं।
- किसी भी API key को Claude चैट, सार्वजनिक GitHub repository या इस ZIP में न डालें।

## लोकल चलाने के लिए
Node.js 20+ चाहिए।

```bash
npm install
npm start
```

लोकल टेस्ट:
- `http://localhost:3000/health`
- MCP endpoint: `http://localhost:3000/mcp`

लोकल URL Claude के remote connector में काम नहीं करेगा; इसके लिए HTTPS पर deploy करना होगा।
