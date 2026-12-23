/* The compiler only touches these types when a project writes documentation files. The page never does, so empty ones replace 1.1 MB of XML reader. */
namespace System.Xml.Linq
{
    public class XObject { }
    public class XNode : XObject { }
    public class XContainer : XNode { }
    public class XDocument : XContainer { }
    public class XElement : XContainer { }
    public class XAttribute : XObject { }
    public class XName { }
}
namespace System.Xml
{
    public class XmlReaderSettings { }
    public class XmlReader { }
}
